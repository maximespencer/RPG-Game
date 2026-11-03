import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PasswordChecklistComponent } from '@app/components/password-checklist/password-checklist.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { LoginNavigationState } from '@app/pages/login-page/login-page.component';
import { PasswordResetApiService, PasswordResetError } from '@app/services/password-reset-api/password-reset-api.service';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { PasswordResetErrorCode } from '@common/enums/password-reset-error-code.enum';
import { TranslatePipe } from '@ngx-translate/core';

export enum ForgotPasswordStep {
    Email = 'email',
    Code = 'code',
    Password = 'password',
}

// Same wait as the server's PASSWORD_RESET.resendDelayMinutes; the server stays the authority (it answers
// RESEND_TOO_SOON with the real wait), this only spares a request the user can't make yet.
const RESEND_DELAY_SECONDS = 120;
const SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;
const CODE_PATTERN = /^\d{6}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
    selector: 'app-forgot-password-page',
    imports: [FormsModule, AlertModalComponent, MatIconModule, NoWhitespaceDirective, PasswordChecklistComponent, TranslatePipe],
    templateUrl: './forgot-password-page.component.html',
    styleUrls: ['../login-page/login-page.component.scss', './forgot-password-page.component.scss'],
})
export class ForgotPasswordPageComponent implements OnDestroy {
    protected readonly alertType = AlertType;
    protected readonly step = ForgotPasswordStep;

    currentStep = ForgotPasswordStep.Email;
    email = '';
    code = '';
    newPassword = '';
    confirmPassword = '';
    showPassword = false;
    isLoading = false;
    errorMessage: string | null = null;
    infoMessage: string | null = null;
    resendSecondsLeft = 0;

    private resetToken: string | null = null;
    private resendTimer: ReturnType<typeof setInterval> | null = null;

    constructor(
        private readonly passwordResetApi: PasswordResetApiService,
        private readonly router: Router,
    ) {}

    get isEmailValid(): boolean {
        return EMAIL_PATTERN.test(this.email.trim());
    }

    get isCodeValid(): boolean {
        return CODE_PATTERN.test(this.code);
    }

    get passwordsMismatch(): boolean {
        return !!this.confirmPassword && this.confirmPassword !== this.newPassword;
    }

    get isPasswordSubmitDisabled(): boolean {
        return this.isLoading || !isPasswordValid(this.newPassword) || this.confirmPassword !== this.newPassword;
    }

    get resendCountdown(): string {
        const minutes = Math.floor(this.resendSecondsLeft / SECONDS_PER_MINUTE);
        const seconds = this.resendSecondsLeft % SECONDS_PER_MINUTE;
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }

    ngOnDestroy(): void {
        this.stopResendTimer();
    }

    async sendCode(): Promise<void> {
        if (this.isLoading || !this.isEmailValid) return;

        await this.run(async () => {
            try {
                await this.passwordResetApi.requestCode(this.email.trim());
                this.startResendTimer(RESEND_DELAY_SECONDS);
            } catch (error) {
                // A code went out less than 2 minutes ago: that one is still usable, so go enter it.
                if (!(error instanceof PasswordResetError && error.code === PasswordResetErrorCode.ResendTooSoon)) throw error;
                this.startResendTimer(error.retryAfterSeconds ?? RESEND_DELAY_SECONDS);
            }
            this.code = '';
            this.currentStep = ForgotPasswordStep.Code;
        });
    }

    async resendCode(): Promise<void> {
        if (this.isLoading || this.resendSecondsLeft > 0) return;

        await this.run(async () => {
            try {
                await this.passwordResetApi.requestCode(this.email.trim());
            } catch (error) {
                if (error instanceof PasswordResetError && error.code === PasswordResetErrorCode.ResendTooSoon) {
                    this.startResendTimer(error.retryAfterSeconds ?? RESEND_DELAY_SECONDS);
                }
                throw error;
            }
            this.code = '';
            this.startResendTimer(RESEND_DELAY_SECONDS);
            this.infoMessage = 'passwordReset.codeResent';
        });
    }

    // A refused code keeps the user on this step: the reset form only opens for a verified code.
    async verifyCode(): Promise<void> {
        if (this.isLoading || !this.isCodeValid) return;

        await this.run(async () => {
            this.resetToken = await this.passwordResetApi.verifyCode(this.email.trim(), this.code);
            this.stopResendTimer();
            this.currentStep = ForgotPasswordStep.Password;
        });
    }

    async resetPassword(): Promise<void> {
        if (this.isPasswordSubmitDisabled || !this.resetToken) return;

        await this.run(async () => {
            try {
                await this.passwordResetApi.resetPassword(this.resetToken as string, this.newPassword);
            } catch (error) {
                // The verified code is spent and its token is no longer accepted: start over.
                if (error instanceof PasswordResetError && error.code === PasswordResetErrorCode.InvalidResetToken) this.restart();
                throw error;
            }
            const state: LoginNavigationState = { toast: 'passwordReset.success' };
            this.router.navigate(['/login'], { state });
        });
    }

    changeEmail(): void {
        this.restart();
    }

    togglePasswordVisibility(): void {
        this.showPassword = !this.showPassword;
    }

    goBack(): void {
        this.router.navigate(['/login']);
    }

    private restart(): void {
        this.stopResendTimer();
        this.resetToken = null;
        this.code = '';
        this.newPassword = '';
        this.confirmPassword = '';
        this.currentStep = ForgotPasswordStep.Email;
    }

    private async run(action: () => Promise<void>): Promise<void> {
        this.isLoading = true;
        this.errorMessage = null;
        try {
            await action();
        } catch (error) {
            this.errorMessage = error instanceof Error ? error.message : AuthMessages.ServerUnreachable;
        } finally {
            this.isLoading = false;
        }
    }

    private startResendTimer(seconds: number): void {
        this.stopResendTimer();
        this.resendSecondsLeft = seconds;
        this.resendTimer = setInterval(() => {
            this.resendSecondsLeft--;
            if (this.resendSecondsLeft <= 0) this.stopResendTimer();
        }, SECOND_MS);
    }

    private stopResendTimer(): void {
        if (this.resendTimer) clearInterval(this.resendTimer);
        this.resendTimer = null;
        this.resendSecondsLeft = 0;
    }
}
