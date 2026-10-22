import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PasswordChecklistComponent } from '@app/components/password-checklist/password-checklist.component';
import { ProfilePictureSelectorComponent } from '@app/components/profile-picture-selector/profile-picture-selector.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AvatarSelection } from '@app/interfaces/avatar-selection.interface';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { getEmailFormatError } from '@app/utils/email-validator.util';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { getUsernameFormatError, normalizeUsername } from '@app/utils/username.util';
import { EXCLUSIVE_PROFILE_AVATARS } from '@common/constants/boutique.const';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ProfileAvatar } from '@common/interfaces/profile-avatar.interface';
import { TranslatePipe } from '@ngx-translate/core';

const VALIDATION_DEBOUNCE_MS = 400;

const EXCLUSIVE_PROFILE_AVATAR_SET = new Set<string>(Object.values(EXCLUSIVE_PROFILE_AVATARS));

@Component({
    selector: 'app-signup-page',
    imports: [
        FormsModule,
        ProfilePictureSelectorComponent,
        AlertModalComponent,
        PasswordChecklistComponent,
        MatIconModule,
        NoWhitespaceDirective,
        TranslatePipe,
    ],
    templateUrl: './signup-page.component.html',
    styleUrl: './signup-page.component.scss',
})
export class SignupPageComponent implements OnDestroy {
    // A new account owns nothing yet: the boutique's exclusive profile avatars are left out.
    protected readonly avatars: ProfileAvatar[] = Object.values(ProfileAvatarEnum)
        .filter((avatar) => !EXCLUSIVE_PROFILE_AVATAR_SET.has(avatar))
        .map((avatar) => ({ avatar, isTaken: false }));
    protected readonly alertType = AlertType;

    email = '';
    username = '';
    password = '';
    confirmPassword = '';
    selectedAvatar: ProfileAvatar | null = null;
    avatarFile: File | null = null;
    avatarPreviewUrl: string | null = null;

    emailError: string | null = null;
    usernameError: string | null = null;
    confirmPasswordError: string | null = null;

    showPassword = false;
    showConfirmPassword = false;

    emailAvailable = false;
    usernameAvailable = false;

    private emailDebounceHandle: ReturnType<typeof setTimeout> | null = null;
    private usernameDebounceHandle: ReturnType<typeof setTimeout> | null = null;
    // Bumped on every check, so an availability answer for text the user has since changed is dropped
    // instead of overwriting the answer for what is in the field now.
    private emailCheckVersion = 0;
    private usernameCheckVersion = 0;

    errorMessage: string | null = null;
    isSubmitting = false;

    constructor(
        private readonly supabaseService: SupabaseService,
        private readonly router: Router,
    ) {}

    get isFormValid(): boolean {
        return (
            this.emailAvailable &&
            this.usernameAvailable &&
            isPasswordValid(this.password) &&
            this.confirmPassword === this.password &&
            !!(this.selectedAvatar || this.avatarFile) &&
            !this.isSubmitting
        );
    }

    selectAvatar(avatar: ProfileAvatar): void {
        this.selectedAvatar = avatar;
        this.clearAvatarFile();
    }

    onAvatarFileSelected(file: File): void {
        this.selectedAvatar = null;
        this.clearAvatarPreview();
        this.avatarFile = file;
        this.avatarPreviewUrl = URL.createObjectURL(file);
    }

    private clearAvatarFile(): void {
        this.avatarFile = null;
        this.clearAvatarPreview();
    }

    private clearAvatarPreview(): void {
        if (this.avatarPreviewUrl) URL.revokeObjectURL(this.avatarPreviewUrl);
        this.avatarPreviewUrl = null;
    }

    get isPasswordFieldValid(): boolean {
        return !!this.password && isPasswordValid(this.password);
    }

    get isPasswordFieldInvalid(): boolean {
        return !!this.password && !isPasswordValid(this.password);
    }

    togglePasswordVisibility(): void {
        this.showPassword = !this.showPassword;
    }

    toggleConfirmPasswordVisibility(): void {
        this.showConfirmPassword = !this.showConfirmPassword;
    }

    validateConfirmPassword(): void {
        if (!this.confirmPassword) {
            this.confirmPasswordError = null;
            return;
        }
        this.confirmPasswordError = this.confirmPassword === this.password ? null : AuthMessages.PasswordMismatch;
    }

    onEmailInput(): void {
        this.emailAvailable = false;
        if (this.emailDebounceHandle) clearTimeout(this.emailDebounceHandle);
        this.emailDebounceHandle = setTimeout(() => void this.checkEmail(), VALIDATION_DEBOUNCE_MS);
    }

    async onEmailBlur(): Promise<void> {
        if (this.emailDebounceHandle) clearTimeout(this.emailDebounceHandle);
        await this.checkEmail();
    }

    onUsernameInput(): void {
        this.usernameAvailable = false;
        if (this.usernameDebounceHandle) clearTimeout(this.usernameDebounceHandle);
        this.usernameDebounceHandle = setTimeout(() => void this.checkUsername(), VALIDATION_DEBOUNCE_MS);
    }

    async onUsernameBlur(): Promise<void> {
        if (this.usernameDebounceHandle) clearTimeout(this.usernameDebounceHandle);
        await this.checkUsername();
    }

    ngOnDestroy(): void {
        if (this.emailDebounceHandle) clearTimeout(this.emailDebounceHandle);
        if (this.usernameDebounceHandle) clearTimeout(this.usernameDebounceHandle);
        this.clearAvatarPreview();
    }

    private async checkEmail(): Promise<void> {
        const version = ++this.emailCheckVersion;
        this.emailAvailable = false;
        const email = this.email.trim();

        const formatError = getEmailFormatError(email);
        if (formatError) {
            this.emailError = formatError;
            return;
        }
        this.emailError = null;

        const available = await this.supabaseService.checkEmailAvailable(email);
        if (version !== this.emailCheckVersion) return;
        this.emailError = available ? null : AuthMessages.EmailTaken;
        this.emailAvailable = available;
    }

    private async checkUsername(): Promise<void> {
        const version = ++this.usernameCheckVersion;
        this.usernameAvailable = false;
        const username = normalizeUsername(this.username);

        this.usernameError = getUsernameFormatError(username);
        if (this.usernameError) return;

        const available = await this.supabaseService.checkUsernameAvailable(username);
        if (version !== this.usernameCheckVersion) return;
        this.usernameError = available ? null : AuthMessages.UsernameTaken;
        this.usernameAvailable = available;
    }

    async submit(): Promise<void> {
        const avatar: AvatarSelection | null = this.avatarFile
            ? { kind: 'uploaded', file: this.avatarFile }
            : this.selectedAvatar
            ? { kind: 'predefined', avatar: this.selectedAvatar.avatar }
            : null;
        if (!this.isFormValid || !avatar) return;

        this.isSubmitting = true;
        this.errorMessage = null;

        try {
            await this.supabaseService.signUpWithProfile(this.email.trim(), this.password, normalizeUsername(this.username), avatar);

            this.router.navigate(['/login']);
        } catch (err) {
            this.errorMessage = (err as Error).message;
            this.isSubmitting = false;
        }
    }

    goToLogin(): void {
        this.router.navigate(['/login']);
    }

    goBack(): void {
        this.router.navigate(['/welcome']);
    }
}
