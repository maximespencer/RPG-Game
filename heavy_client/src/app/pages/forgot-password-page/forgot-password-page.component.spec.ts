import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { PasswordResetApiService, PasswordResetError } from '@app/services/password-reset-api/password-reset-api.service';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { ForgotPasswordPageComponent, ForgotPasswordStep } from './forgot-password-page.component';

describe('ForgotPasswordPageComponent', () => {
    const EMAIL = 'player@test.com';
    const STRONG_PASSWORD = 'NewPass1!';
    const RESEND_DELAY_SECONDS = 120;
    const SECOND_MS = 1000;
    const SERVER_WAIT_SECONDS = 42;

    let component: ForgotPasswordPageComponent;
    let fixture: ComponentFixture<ForgotPasswordPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let apiSpy: jasmine.SpyObj<PasswordResetApiService>;

    const refusal = (code: PasswordResetErrorCode, retryAfterSeconds?: number) =>
        new PasswordResetError(`passwordReset.errors.${code}`, code, retryAfterSeconds);

    const atCodeStep = async (): Promise<void> => {
        component.email = EMAIL;
        await component.sendCode();
    };

    const atPasswordStep = async (): Promise<void> => {
        await atCodeStep();
        component.code = '123456';
        await component.verifyCode();
        component.newPassword = STRONG_PASSWORD;
        component.confirmPassword = STRONG_PASSWORD;
    };

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);
        apiSpy = jasmine.createSpyObj('PasswordResetApiService', ['requestCode', 'verifyCode', 'resetPassword']);
        apiSpy.requestCode.and.resolveTo();
        apiSpy.verifyCode.and.resolveTo('token-1');
        apiSpy.resetPassword.and.resolveTo();

        await TestBed.configureTestingModule({
            imports: [ForgotPasswordPageComponent],
            providers: [
                provideTranslateService(),
                { provide: Router, useValue: routerSpy },
                { provide: PasswordResetApiService, useValue: apiSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ForgotPasswordPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => component.ngOnDestroy());

    describe('email step', () => {
        it('only sends a code for a well-formed email', async () => {
            component.email = 'not-an-email';
            await component.sendCode();

            expect(apiSpy.requestCode).not.toHaveBeenCalled();
            expect(component.currentStep).toBe(ForgotPasswordStep.Email);
        });

        it('sends a code to the trimmed email and moves on to entering it', async () => {
            component.email = `  ${EMAIL} `;

            await component.sendCode();

            expect(apiSpy.requestCode).toHaveBeenCalledWith(EMAIL);
            expect(component.currentStep).toBe(ForgotPasswordStep.Code);
            expect(component.resendSecondsLeft).toBe(RESEND_DELAY_SECONDS);
        });

        it('goes to the code step when a code was already sent recently, with the server’s wait', async () => {
            apiSpy.requestCode.and.rejectWith(refusal(PasswordResetErrorCode.ResendTooSoon, SERVER_WAIT_SECONDS));

            await atCodeStep();

            expect(component.currentStep).toBe(ForgotPasswordStep.Code);
            expect(component.resendSecondsLeft).toBe(SERVER_WAIT_SECONDS);
            expect(component.errorMessage).toBeNull();
        });

        it('stays on the email step and shows the error when sending fails', async () => {
            apiSpy.requestCode.and.rejectWith(new PasswordResetError('passwordReset.errors.generic'));

            await atCodeStep();

            expect(component.currentStep).toBe(ForgotPasswordStep.Email);
            expect(component.errorMessage).toBe('passwordReset.errors.generic');
        });
    });

    describe('code step', () => {
        it('opens the reset form for a verified code', async () => {
            await atCodeStep();
            component.code = '123456';

            await component.verifyCode();

            expect(apiSpy.verifyCode).toHaveBeenCalledWith(EMAIL, '123456');
            expect(component.currentStep).toBe(ForgotPasswordStep.Password);
        });

        it('keeps the reset form closed and shows an error for a refused code', async () => {
            apiSpy.verifyCode.and.rejectWith(refusal(PasswordResetErrorCode.InvalidCode));
            await atCodeStep();
            component.code = '000000';

            await component.verifyCode();

            expect(component.currentStep).toBe(ForgotPasswordStep.Code);
            expect(component.errorMessage).toBe(`passwordReset.errors.${PasswordResetErrorCode.InvalidCode}`);
        });

        it('does not verify a code that is not 6 digits', async () => {
            await atCodeStep();
            component.code = '12a45';

            await component.verifyCode();

            expect(apiSpy.verifyCode).not.toHaveBeenCalled();
        });

        it('blocks resending until the 2-minute countdown is over', fakeAsync(() => {
            component.email = EMAIL;
            void component.sendCode();
            tick();

            void component.resendCode();
            tick();
            expect(apiSpy.requestCode).toHaveBeenCalledTimes(1);
            expect(component.resendCountdown).toBe('2:00');

            tick((RESEND_DELAY_SECONDS - 1) * SECOND_MS);
            expect(component.resendCountdown).toBe('0:01');
            tick(SECOND_MS);
            expect(component.resendSecondsLeft).toBe(0);

            void component.resendCode();
            tick();
            expect(apiSpy.requestCode).toHaveBeenCalledTimes(2);
            expect(component.infoMessage).toBe('passwordReset.codeResent');
            expect(component.resendSecondsLeft).toBe(RESEND_DELAY_SECONDS);
            discardPeriodicTasks();
        }));

        it('goes back to the email step to change the address', async () => {
            await atCodeStep();

            component.changeEmail();

            expect(component.currentStep).toBe(ForgotPasswordStep.Email);
            expect(component.resendSecondsLeft).toBe(0);
        });
    });

    describe('password step', () => {
        it('requires a valid password, entered twice', async () => {
            await atPasswordStep();

            component.confirmPassword = 'Different1!';
            expect(component.passwordsMismatch).toBeTrue();
            expect(component.isPasswordSubmitDisabled).toBeTrue();

            component.newPassword = component.confirmPassword = 'weak';
            expect(component.isPasswordSubmitDisabled).toBeTrue();

            component.newPassword = component.confirmPassword = STRONG_PASSWORD;
            expect(component.isPasswordSubmitDisabled).toBeFalse();
        });

        it('resets the password with the token, then redirects to the login page', async () => {
            await atPasswordStep();

            await component.resetPassword();

            expect(apiSpy.resetPassword).toHaveBeenCalledWith('token-1', STRONG_PASSWORD);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], { state: { toast: 'passwordReset.success' } });
        });

        it('starts over when the reset token is no longer accepted', async () => {
            apiSpy.resetPassword.and.rejectWith(refusal(PasswordResetErrorCode.InvalidResetToken));
            await atPasswordStep();

            await component.resetPassword();

            expect(component.currentStep).toBe(ForgotPasswordStep.Email);
            expect(component.errorMessage).toBe(`passwordReset.errors.${PasswordResetErrorCode.InvalidResetToken}`);
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });
    });

    it('returns to the login page', () => {
        component.goBack();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/login']);
    });
});
