import { MINUTE_MS, PASSWORD_RESET } from '@app/constants/password-reset.consts';
import { Mail, MailerService } from '@app/services/mailer/mailer.service';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PasswordResetService } from './password-reset.service';

type Row = Record<string, unknown>;

// An in-memory stand-in for public.password_reset_codes, supporting just the query shapes the
// service uses, so the tests check the flow's rules rather than which calls were made.
class FakeQuery implements PromiseLike<{ data: unknown; error: null }> {
    private readonly filters: [string, unknown][] = [];
    private returning = false;

    constructor(
        private readonly rows: Map<string, Row>,
        private readonly op: 'select' | 'update' | 'delete',
        private readonly patch: Row = {},
    ) {}

    eq(column: string, value: unknown): this {
        this.filters.push([column, value]);
        return this;
    }

    select(): this {
        this.returning = true;
        return this;
    }

    async maybeSingle(): Promise<{ data: Row | null; error: null }> {
        const [row] = this.matching();
        return { data: row ? { ...row } : null, error: null };
    }

    then<T1, T2>(
        onFulfilled?: (value: { data: unknown; error: null }) => T1 | PromiseLike<T1>,
        onRejected?: (reason: unknown) => T2 | PromiseLike<T2>,
    ) {
        return Promise.resolve(this.run()).then(onFulfilled, onRejected);
    }

    private run(): { data: unknown; error: null } {
        const matched = this.matching();
        for (const row of matched) {
            if (this.op === 'update') Object.assign(row, this.patch);
            if (this.op === 'delete') this.rows.delete(row.user_id as string);
        }
        return { data: this.op === 'select' || this.returning ? matched.map((row) => ({ ...row })) : null, error: null };
    }

    private matching(): Row[] {
        return [...this.rows.values()].filter((row) => this.filters.every(([column, value]) => row[column] === value));
    }
}

const USER_ID = 'user-1';
const EMAIL = 'player@test.com';
const STRONG_PASSWORD = 'NewPass1!';
const HALF_MINUTE_MS = MINUTE_MS / 2;

describe('PasswordResetService', () => {
    let service: PasswordResetService;
    let rows: Map<string, Row>;
    let now: number;
    let accountLanguage: string | null;
    const updateUserById = jest.fn();
    const send = jest.fn<Promise<void>, [Mail]>();

    const lastSentCode = (): string => /\b(\d{6})\b/.exec(send.mock.calls.at(-1)[0].text)[1];

    const expectRefusal = async (promise: Promise<unknown>, code: PasswordResetErrorCode): Promise<HttpException> => {
        const error = await promise.then(
            () => null,
            (reason: unknown) => reason,
        );
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getResponse()).toEqual(expect.objectContaining({ code }));
        return error as HttpException;
    };

    const verifiedToken = async (): Promise<string> => {
        await service.requestCode(EMAIL);
        return service.verifyCode(EMAIL, lastSentCode());
    };

    beforeEach(async () => {
        rows = new Map();
        now = Date.parse('2026-11-02T12:00:00Z');
        jest.spyOn(Date, 'now').mockImplementation(() => now);
        accountLanguage = 'fr';
        updateUserById.mockReset().mockResolvedValue({ error: null });
        send.mockReset().mockResolvedValue();

        const client = {
            // eslint-disable-next-line @typescript-eslint/naming-convention -- Postgres RPC parameter name
            rpc: jest.fn(async (_name: string, params: { p_email: string }) => ({
                // eslint-disable-next-line @typescript-eslint/naming-convention -- database column name
                data: accountLanguage && params.p_email.toLowerCase() === EMAIL ? [{ user_id: USER_ID, language: accountLanguage }] : [],
                error: null,
            })),
            from: () => ({
                select: () => new FakeQuery(rows, 'select'),
                update: (patch: Row) => new FakeQuery(rows, 'update', patch),
                delete: () => new FakeQuery(rows, 'delete'),
                upsert: async (row: Row) => {
                    rows.set(row.user_id as string, { ...row });
                    return { error: null };
                },
            }),
            auth: { admin: { updateUserById } },
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PasswordResetService,
                { provide: SupabaseAdminService, useValue: { client } },
                { provide: MailerService, useValue: { send } },
            ],
        }).compile();

        service = module.get(PasswordResetService);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('requestCode', () => {
        it('emails a 6-digit code to the address, and stores only its hash', async () => {
            await service.requestCode(EMAIL);

            expect(send).toHaveBeenCalledTimes(1);
            expect(send.mock.calls[0][0].to).toBe(EMAIL);
            const code = lastSentCode();
            expect(JSON.stringify([...rows.values()])).not.toContain(code);
        });

        it('writes the email in the account language', async () => {
            accountLanguage = 'en';

            await service.requestCode(EMAIL);

            expect(send.mock.calls[0][0].subject).toBe('Your password reset code');
        });

        it('does nothing, without failing, for an email with no account', async () => {
            await expect(service.requestCode('nobody@test.com')).resolves.toBeUndefined();

            expect(send).not.toHaveBeenCalled();
            expect(rows.size).toBe(0);
        });

        it('refuses a new code before the 2-minute delay, saying how long to wait', async () => {
            await service.requestCode(EMAIL);
            now += PASSWORD_RESET.resendDelayMinutes * MINUTE_MS - HALF_MINUTE_MS;

            const error = await expectRefusal(service.requestCode(EMAIL), PasswordResetErrorCode.ResendTooSoon);

            expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
            expect(error.getResponse()).toEqual(expect.objectContaining({ retryAfterSeconds: 30 }));
            expect(send).toHaveBeenCalledTimes(1);
        });

        it('sends a new code after the delay, and the previous one stops working', async () => {
            await service.requestCode(EMAIL);
            const firstCode = lastSentCode();
            now += PASSWORD_RESET.resendDelayMinutes * MINUTE_MS;

            await service.requestCode(EMAIL);

            expect(send).toHaveBeenCalledTimes(2);
            const secondCode = lastSentCode();
            if (firstCode !== secondCode) {
                await expectRefusal(service.verifyCode(EMAIL, firstCode), PasswordResetErrorCode.InvalidCode);
            }
            await expect(service.verifyCode(EMAIL, secondCode)).resolves.toEqual(expect.any(String));
        });

        it('forgets a code whose email could not be sent, so a retry is not delayed', async () => {
            send.mockRejectedValueOnce(new ServiceUnavailableException());

            await expect(service.requestCode(EMAIL)).rejects.toThrow(ServiceUnavailableException);

            expect(rows.size).toBe(0);
            await expect(service.requestCode(EMAIL)).resolves.toBeUndefined();
        });
    });

    describe('verifyCode', () => {
        it('exchanges a correct code for a reset token', async () => {
            await service.requestCode(EMAIL);

            await expect(service.verifyCode(EMAIL, lastSentCode())).resolves.toEqual(expect.any(String));
        });

        it('accepts a code only once', async () => {
            await service.requestCode(EMAIL);
            const code = lastSentCode();
            await service.verifyCode(EMAIL, code);

            await expectRefusal(service.verifyCode(EMAIL, code), PasswordResetErrorCode.InvalidCode);
        });

        it('accepts a code until 5 minutes after it was sent, and refuses it from then on', async () => {
            await service.requestCode(EMAIL);
            const code = lastSentCode();

            now += PASSWORD_RESET.codeTtlMinutes * MINUTE_MS;

            await expectRefusal(service.verifyCode(EMAIL, code), PasswordResetErrorCode.ExpiredCode);
            now -= 1;
            await expect(service.verifyCode(EMAIL, code)).resolves.toEqual(expect.any(String));
        });

        it('refuses a wrong code', async () => {
            await service.requestCode(EMAIL);
            const wrongCode = lastSentCode() === '000000' ? '000001' : '000000';

            const error = await expectRefusal(service.verifyCode(EMAIL, wrongCode), PasswordResetErrorCode.InvalidCode);

            expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
        });

        it('locks the code after too many wrong attempts, even if the right one comes next', async () => {
            await service.requestCode(EMAIL);
            const code = lastSentCode();
            const wrongCode = code === '000000' ? '000001' : '000000';

            for (let attempt = 1; attempt < PASSWORD_RESET.maxFailedAttempts; attempt++) {
                await expectRefusal(service.verifyCode(EMAIL, wrongCode), PasswordResetErrorCode.InvalidCode);
            }
            await expectRefusal(service.verifyCode(EMAIL, wrongCode), PasswordResetErrorCode.TooManyAttempts);

            await expectRefusal(service.verifyCode(EMAIL, code), PasswordResetErrorCode.TooManyAttempts);
        });

        it('refuses any code when none was requested, or for an unknown email', async () => {
            await expectRefusal(service.verifyCode(EMAIL, '123456'), PasswordResetErrorCode.InvalidCode);
            await expectRefusal(service.verifyCode('nobody@test.com', '123456'), PasswordResetErrorCode.InvalidCode);
        });
    });

    describe('resetPassword', () => {
        it('sets the new password on the account', async () => {
            const token = await verifiedToken();

            await service.resetPassword(token, STRONG_PASSWORD);

            expect(updateUserById).toHaveBeenCalledWith(USER_ID, { password: STRONG_PASSWORD });
            expect(rows.size).toBe(0);
        });

        it('accepts a reset token only once', async () => {
            const token = await verifiedToken();
            await service.resetPassword(token, STRONG_PASSWORD);

            await expectRefusal(service.resetPassword(token, STRONG_PASSWORD), PasswordResetErrorCode.InvalidResetToken);
            expect(updateUserById).toHaveBeenCalledTimes(1);
        });

        it('refuses an unknown or expired reset token', async () => {
            await expectRefusal(service.resetPassword('not-a-token', STRONG_PASSWORD), PasswordResetErrorCode.InvalidResetToken);

            const token = await verifiedToken();
            now += PASSWORD_RESET.resetTokenTtlMinutes * MINUTE_MS;

            await expectRefusal(service.resetPassword(token, STRONG_PASSWORD), PasswordResetErrorCode.InvalidResetToken);
            expect(updateUserById).not.toHaveBeenCalled();
        });

        it('refuses a password that does not meet the requirements', async () => {
            const token = await verifiedToken();

            for (const weak of ['Short1!', 'nouppercase1!', 'NOLOWERCASE1!', 'NoDigits!!', 'NoSpecial11', 'Has space1!']) {
                await expectRefusal(service.resetPassword(token, weak), PasswordResetErrorCode.WeakPassword);
            }
            expect(updateUserById).not.toHaveBeenCalled();
        });

        it('keeps the token usable when the password update fails', async () => {
            const token = await verifiedToken();
            updateUserById.mockResolvedValueOnce({ error: { message: 'boom' } });

            await expect(service.resetPassword(token, STRONG_PASSWORD)).rejects.toThrow();

            await expect(service.resetPassword(token, STRONG_PASSWORD)).resolves.toBeUndefined();
        });
    });
});
