import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { environment } from 'src/environments/environment';
import { PasswordResetApiService, PasswordResetError } from './password-reset-api.service';

describe('PasswordResetApiService', () => {
    const SERVER_WAIT_SECONDS = 42;
    const apiUrl = `${environment.serverUrl}/api/auth/password-reset`;
    let service: PasswordResetApiService;
    let http: HttpTestingController;

    const rejection = async (promise: Promise<unknown>): Promise<PasswordResetError> => promise.then(
            () => {
                throw new Error('expected a rejection');
            },
            (error: PasswordResetError) => error,
        );

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(PasswordResetApiService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('requests a code for the email', async () => {
        const result = service.requestCode('player@test.com');

        const request = http.expectOne(`${apiUrl}/request`);
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({ email: 'player@test.com' });
        request.flush(null, { status: 204, statusText: 'No Content' });
        await expectAsync(result).toBeResolved();
    });

    it('returns the reset token of a verified code', async () => {
        const result = service.verifyCode('player@test.com', '123456');

        const request = http.expectOne(`${apiUrl}/verify`);
        expect(request.request.body).toEqual({ email: 'player@test.com', code: '123456' });
        request.flush({ resetToken: 'token-1' });
        expect(await result).toBe('token-1');
    });

    it('sends the new password with the reset token', async () => {
        const result = service.resetPassword('token-1', 'NewPass1!');

        const request = http.expectOne(`${apiUrl}/confirm`);
        expect(request.request.body).toEqual({ resetToken: 'token-1', password: 'NewPass1!' });
        request.flush(null, { status: 204, statusText: 'No Content' });
        await expectAsync(result).toBeResolved();
    });

    it('turns a refusal into its message key, keeping the wait time', async () => {
        const result = rejection(service.requestCode('player@test.com'));

        http.expectOne(`${apiUrl}/request`).flush(
            { code: PasswordResetErrorCode.ResendTooSoon, retryAfterSeconds: SERVER_WAIT_SECONDS },
            { status: 429, statusText: 'Too Many Requests' },
        );

        const error = await result;
        expect(error.message).toBe('passwordReset.errors.resendTooSoon');
        expect(error.code).toBe(PasswordResetErrorCode.ResendTooSoon);
        expect(error.retryAfterSeconds).toBe(SERVER_WAIT_SECONDS);
    });

    it('reports an unreachable server', async () => {
        const result = rejection(service.verifyCode('player@test.com', '123456'));

        http.expectOne(`${apiUrl}/verify`).error(new ProgressEvent('error'), { status: 0 });

        expect((await result).message).toBe(AuthMessages.ServerUnreachable);
    });

    it('reports any other failure as a generic error', async () => {
        const result = rejection(service.resetPassword('token-1', 'NewPass1!'));

        http.expectOne(`${apiUrl}/confirm`).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

        const error = await result;
        expect(error.message).toBe('passwordReset.errors.generic');
        expect(error.code).toBeUndefined();
    });
});
