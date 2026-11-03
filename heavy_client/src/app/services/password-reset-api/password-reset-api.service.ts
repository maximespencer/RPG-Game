import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

const ERROR_KEYS: Record<PasswordResetErrorCode, string> = {
    [PasswordResetErrorCode.ResendTooSoon]: 'passwordReset.errors.resendTooSoon',
    [PasswordResetErrorCode.InvalidCode]: 'passwordReset.errors.invalidCode',
    [PasswordResetErrorCode.ExpiredCode]: 'passwordReset.errors.expiredCode',
    [PasswordResetErrorCode.TooManyAttempts]: 'passwordReset.errors.tooManyAttempts',
    [PasswordResetErrorCode.InvalidResetToken]: 'passwordReset.errors.invalidResetToken',
    [PasswordResetErrorCode.WeakPassword]: 'passwordReset.errors.weakPassword',
};

// A refusal from the server, already turned into the i18n key to show. `code` is undefined for
// failures that aren't a refusal (server unreachable, unexpected error).
export class PasswordResetError extends Error {
    constructor(
        message: string,
        readonly code?: PasswordResetErrorCode,
        readonly retryAfterSeconds?: number,
    ) {
        super(message);
    }
}

@Injectable({ providedIn: 'root' })
export class PasswordResetApiService {
    private readonly apiUrl = `${environment.serverUrl}/api/auth/password-reset`;

    constructor(private readonly http: HttpClient) {}

    async requestCode(email: string): Promise<void> {
        await this.call(this.http.post<void>(`${this.apiUrl}/request`, { email }));
    }

    async verifyCode(email: string, code: string): Promise<string> {
        const { resetToken } = await this.call(this.http.post<{ resetToken: string }>(`${this.apiUrl}/verify`, { email, code }));
        return resetToken;
    }

    async resetPassword(resetToken: string, password: string): Promise<void> {
        await this.call(this.http.post<void>(`${this.apiUrl}/confirm`, { resetToken, password }));
    }

    private async call<T>(request: Observable<T>): Promise<T> {
        try {
            return await firstValueFrom(request);
        } catch (error) {
            throw PasswordResetApiService.toError(error);
        }
    }

    private static toError(error: unknown): PasswordResetError {
        if (!(error instanceof HttpErrorResponse) || error.status === 0) {
            return new PasswordResetError(AuthMessages.ServerUnreachable);
        }
        const body = error.error as { code?: PasswordResetErrorCode; retryAfterSeconds?: number } | null;
        const key = body?.code ? ERROR_KEYS[body.code] : undefined;
        return body && key ? new PasswordResetError(key, body.code, body.retryAfterSeconds) : new PasswordResetError('passwordReset.errors.generic');
    }
}
