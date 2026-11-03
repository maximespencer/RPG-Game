import { MINUTE_MS, PASSWORD_RESET, SECOND_MS } from '@app/constants/password-reset.consts';
import { MailerService } from '@app/services/mailer/mailer.service';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { HttpException, HttpStatus, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';

/* eslint-disable @typescript-eslint/naming-convention -- Supabase returns database column names verbatim */
interface ResetAccountRow {
    user_id: string;
    language: string;
}

interface ResetCodeRow {
    user_id: string;
    code_hash: string | null;
    code_expires_at: string;
    sent_at: string;
    failed_attempts: number;
    reset_token_expires_at: string | null;
}
/* eslint-enable @typescript-eslint/naming-convention */

const TABLE = 'password_reset_codes';

// Same rules as the clients' password checklists (8 to 72 characters, upper, lower, digit, special, no space).
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72;
const isStrongPassword = (password: string): boolean =>
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH &&
    !/\s/.test(password) &&
    [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9\s]/].every((rule) => rule.test(password));

const MESSAGES: Record<PasswordResetErrorCode, string> = {
    [PasswordResetErrorCode.ResendTooSoon]: 'Veuillez patienter avant de demander un nouveau code',
    [PasswordResetErrorCode.InvalidCode]: 'Code de vérification invalide',
    [PasswordResetErrorCode.ExpiredCode]: 'Code de vérification expiré',
    [PasswordResetErrorCode.TooManyAttempts]: 'Trop de tentatives, demandez un nouveau code',
    [PasswordResetErrorCode.InvalidResetToken]: 'Demande de réinitialisation invalide ou expirée',
    [PasswordResetErrorCode.WeakPassword]: 'Le mot de passe ne respecte pas les exigences',
};

const refusal = (code: PasswordResetErrorCode, extra: Record<string, unknown> = {}): HttpException => {
    const status = code === PasswordResetErrorCode.ResendTooSoon ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_REQUEST;
    return new HttpException({ statusCode: status, code, message: MESSAGES[code], ...extra }, status);
};

// The account id salts the hash, so one precomputed table of the 10^6 codes can't cover every row.
const hashCode = (userId: string, code: string): string => createHash('sha256').update(`${userId}:${code}`).digest('hex');
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const sameHash = (a: string, b: string): boolean => timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

// Forgot-password flow: request a code by email -> verify it -> set the new password with the token
// the verification hands out. Codes live in public.password_reset_codes, one row per account.
@Injectable()
export class PasswordResetService {
    private readonly logger = new Logger(PasswordResetService.name);

    constructor(
        private readonly supabaseAdmin: SupabaseAdminService,
        private readonly mailer: MailerService,
    ) {}

    // An unknown email succeeds silently: the answer must not reveal which emails have an account.
    async requestCode(email: string): Promise<void> {
        const account = await this.findAccount(email);
        if (!account) return;

        const existing = await this.findCodeByUser(account.user_id);
        const now = Date.now();
        if (existing) {
            const retryAfterMs = Date.parse(existing.sent_at) + PASSWORD_RESET.resendDelayMinutes * MINUTE_MS - now;
            if (retryAfterMs > 0) {
                throw refusal(PasswordResetErrorCode.ResendTooSoon, { retryAfterSeconds: Math.ceil(retryAfterMs / SECOND_MS) });
            }
        }

        const code = randomInt(0, PASSWORD_RESET.codeSpace)
            .toString()
            .padStart(PASSWORD_RESET.codeLength, '0');
        // Overwriting the row is what invalidates the previous code (and any token it led to).
        const { error } = await this.supabaseAdmin.client.from(TABLE).upsert({
            /* eslint-disable @typescript-eslint/naming-convention -- database column names */
            user_id: account.user_id,
            code_hash: hashCode(account.user_id, code),
            code_expires_at: new Date(now + PASSWORD_RESET.codeTtlMinutes * MINUTE_MS).toISOString(),
            sent_at: new Date(now).toISOString(),
            failed_attempts: 0,
            reset_token_hash: null,
            reset_token_expires_at: null,
            /* eslint-enable @typescript-eslint/naming-convention */
        });
        if (error) {
            this.logger.error(`Supabase: ${error.message}`);
            throw new InternalServerErrorException('Impossible de générer le code de vérification');
        }

        try {
            await this.mailer.send({ to: email, ...this.codeMail(code, account.language) });
        } catch (sendError) {
            // A code that never arrived must not hold the user back for the resend delay.
            await this.supabaseAdmin.client.from(TABLE).delete().eq('user_id', account.user_id);
            throw sendError;
        }
    }

    // A correct code is used up here; the token it is exchanged for authorizes the password change.
    async verifyCode(email: string, code: string): Promise<string> {
        const account = await this.findAccount(email);
        const row = account ? await this.findCodeByUser(account.user_id) : null;
        if (!row?.code_hash) {
            throw refusal(PasswordResetErrorCode.InvalidCode);
        }
        if (Date.parse(row.code_expires_at) <= Date.now()) {
            throw refusal(PasswordResetErrorCode.ExpiredCode);
        }
        if (row.failed_attempts >= PASSWORD_RESET.maxFailedAttempts) {
            throw refusal(PasswordResetErrorCode.TooManyAttempts);
        }

        if (!sameHash(row.code_hash, hashCode(row.user_id, code))) {
            const failedAttempts = row.failed_attempts + 1;
            await this.supabaseAdmin.client
                .from(TABLE)
                // eslint-disable-next-line @typescript-eslint/naming-convention -- database column name
                .update({ failed_attempts: failedAttempts })
                .eq('user_id', row.user_id);
            const lockedOut = failedAttempts >= PASSWORD_RESET.maxFailedAttempts;
            throw refusal(lockedOut ? PasswordResetErrorCode.TooManyAttempts : PasswordResetErrorCode.InvalidCode);
        }

        const token = randomBytes(PASSWORD_RESET.resetTokenBytes).toString('base64url');
        // Matching on the code hash makes this the single winner if the same code is verified twice at once.
        const { data, error } = await this.supabaseAdmin.client
            .from(TABLE)
            .update({
                /* eslint-disable @typescript-eslint/naming-convention -- database column names */
                code_hash: null,
                reset_token_hash: hashToken(token),
                reset_token_expires_at: new Date(Date.now() + PASSWORD_RESET.resetTokenTtlMinutes * MINUTE_MS).toISOString(),
                /* eslint-enable @typescript-eslint/naming-convention */
            })
            .eq('user_id', row.user_id)
            .eq('code_hash', row.code_hash)
            .select('user_id');
        if (error) {
            this.logger.error(`Supabase: ${error.message}`);
            throw new InternalServerErrorException('Impossible de vérifier le code');
        }
        if (!data?.length) {
            throw refusal(PasswordResetErrorCode.InvalidCode);
        }
        return token;
    }

    async resetPassword(resetToken: string, password: string): Promise<void> {
        if (!isStrongPassword(password)) {
            throw refusal(PasswordResetErrorCode.WeakPassword);
        }

        const { data, error } = await this.supabaseAdmin.client
            .from(TABLE)
            .select('user_id, reset_token_expires_at')
            .eq('reset_token_hash', hashToken(resetToken))
            .maybeSingle();
        if (error) {
            this.logger.error(`Supabase: ${error.message}`);
            throw new InternalServerErrorException('Impossible de réinitialiser le mot de passe');
        }
        const row = data as Pick<ResetCodeRow, 'user_id' | 'reset_token_expires_at'> | null;
        if (!row?.reset_token_expires_at || Date.parse(row.reset_token_expires_at) <= Date.now()) {
            throw refusal(PasswordResetErrorCode.InvalidResetToken);
        }

        const { error: updateError } = await this.supabaseAdmin.client.auth.admin.updateUserById(row.user_id, { password });
        if (updateError) {
            this.logger.error(`Supabase: ${updateError.message}`);
            throw new InternalServerErrorException('Impossible de réinitialiser le mot de passe');
        }
        // Deleted only once the password changed, so a failed update can be retried with the same token.
        await this.supabaseAdmin.client.from(TABLE).delete().eq('user_id', row.user_id);
    }

    private async findAccount(email: string): Promise<ResetAccountRow | null> {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- Postgres RPC parameter name
        const { data, error } = await this.supabaseAdmin.client.rpc('password_reset_account', { p_email: email.trim() });
        if (error) {
            this.logger.error(`Supabase: ${error.message}`);
            throw new InternalServerErrorException('Impossible de vérifier le courriel');
        }
        return ((data ?? []) as ResetAccountRow[])[0] ?? null;
    }

    private async findCodeByUser(userId: string): Promise<ResetCodeRow | null> {
        const { data, error } = await this.supabaseAdmin.client
            .from(TABLE)
            .select('user_id, code_hash, code_expires_at, sent_at, failed_attempts, reset_token_expires_at')
            .eq('user_id', userId)
            .maybeSingle();
        if (error) {
            this.logger.error(`Supabase: ${error.message}`);
            throw new InternalServerErrorException('Impossible de lire le code de vérification');
        }
        return data as ResetCodeRow | null;
    }

    // Sent in the account's language (profiles.language), since the user isn't signed in to pick one.
    private codeMail(code: string, language: string): { subject: string; text: string } {
        const minutes = PASSWORD_RESET.codeTtlMinutes;
        return language === 'en'
            ? {
                  subject: 'Your password reset code',
                  text:
                      `Your verification code is ${code}.\n\nIt is valid for ${minutes} minutes and can only be used once. ` +
                      'If you did not ask to reset your password, you can ignore this email.',
              }
            : {
                  subject: 'Votre code de réinitialisation du mot de passe',
                  text:
                      `Votre code de vérification est ${code}.\n\n` +
                      `Il est valide pendant ${minutes} minutes et ne peut être utilisé qu’une seule fois. ` +
                      'Si vous n’avez pas demandé de réinitialisation, ignorez ce courriel.',
              };
    }
}
