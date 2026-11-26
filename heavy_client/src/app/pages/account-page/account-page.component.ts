import { Component, DestroyRef, inject, OnDestroy, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AccountManagementSectionComponent } from '@app/components/account-management-section/account-management-section.component';
import { AccountPreferencesSectionComponent } from '@app/components/account-preferences-section/account-preferences-section.component';
import { AccountProfileSectionComponent } from '@app/components/account-profile-section/account-profile-section.component';
import { AccountSecuritySectionComponent } from '@app/components/account-security-section/account-security-section.component';
import { AccountStatisticsSectionComponent } from '@app/components/account-statistics-section/account-statistics-section.component';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { DeleteAccountDialogComponent } from '@app/components/delete-account-dialog/delete-account-dialog.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AvatarSelection } from '@app/interfaces/avatar-selection.interface';
import { UserGameModeStatistics } from '@app/interfaces/user-game-statistics.interface';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { EquipmentService } from '@app/services/equipment/equipment.service';
import { LanguageService } from '@app/services/language/language.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { ThemeService } from '@app/services/theme/theme.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { getEmailFormatError } from '@app/utils/email-validator.util';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { getUsernameFormatError, isSameUsername, normalizeUsername } from '@app/utils/username.util';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { ProfileAvatar } from '@common/interfaces/profile-avatar.interface';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

@Component({
    selector: 'app-account-page',
    imports: [
        AccountManagementSectionComponent,
        AccountPreferencesSectionComponent,
        AccountProfileSectionComponent,
        AccountSecuritySectionComponent,
        AccountStatisticsSectionComponent,
        AlertModalComponent,
        DeleteAccountDialogComponent,
        PageHeaderComponent,
        TranslatePipe,
    ],
    templateUrl: './account-page.component.html',
    styleUrl: './account-page.component.scss',
})
export class AccountPageComponent implements OnInit, OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    private readonly userStatisticsService = inject(UserStatisticsService);
    private readonly wallet = inject(WalletStoreService);
    private readonly equipment = inject(EquipmentService);
    private readonly sessionPresence = inject(SessionPresenceService);

    protected readonly avatars: ProfileAvatar[] = Object.values(ProfileAvatarEnum).map((avatar) => ({ avatar, isTaken: false }));
    protected readonly alertType = AlertType;
    protected readonly accountTab = AccountTab;
    protected readonly themeOptions: readonly { value: ThemeEnum; label: string }[] = [
        { value: ThemeEnum.Dark, label: 'account.themeDark' },
        { value: ThemeEnum.Light, label: 'account.themeLight' },
    ];
    protected readonly languageOptions: readonly { value: LanguageEnum; label: string }[] = [
        { value: LanguageEnum.French, label: 'account.languageFrench' },
        { value: LanguageEnum.English, label: 'account.languageEnglish' },
    ];

    activeTab: AccountTab = AccountTab.Profile;
    // Where Back leads: the page the account was opened from, when it can be returned to.
    returnPath = '/home';

    currentUser: UserProfile | null = null;

    statistics: UserGameModeStatistics[] = [];
    isLoadingStatistics = false;
    statisticsLoadFailed = false;
    private hasLoadedStatistics = false;

    editUsername = '';
    usernameError: string | null = null;
    isSavingUsername = false;
    private usernameAvailable = true;
    private usernameCheckVersion = 0;
    // The latest blur check. Clicking "Enregistrer" blurs the field first, so the save has to wait for
    // this verdict instead of acting on the one from before the edit.
    private usernameCheck: Promise<void> = Promise.resolve();

    editEmail = '';
    emailError: string | null = null;
    isSavingEmail = false;
    private emailAvailable = true;
    private emailCheckVersion = 0;
    private emailCheck: Promise<void> = Promise.resolve();

    editAvatar: ProfileAvatar | null = null;
    avatarFile: File | null = null;
    avatarPreviewUrl: string | null = null;
    private avatarTouched = false;

    newPassword = '';
    confirmPassword = '';
    confirmPasswordError: string | null = null;
    showPassword = false;
    showConfirmPassword = false;

    successMessage: string | null = null;
    errorMessage: string | null = null;

    showDeleteDialog = false;
    isDeleting = false;

    constructor(
        private readonly supabaseService: SupabaseService,
        private readonly authStateService: AuthStateService,
        private readonly themeService: ThemeService,
        protected readonly languageService: LanguageService,
        private readonly router: Router,
        private readonly chatSession: ChatSessionService,
    ) {
        // Only valid during construction - getCurrentNavigation() returns null afterwards, same as
        // WelcomePageComponent's toast state.
        const navigationState = this.router.getCurrentNavigation()?.extras.state as { tab?: AccountTab; returnUrl?: string } | undefined;
        if (navigationState?.tab) this.activeTab = navigationState.tab;
        if (navigationState?.returnUrl) this.returnPath = navigationState.returnUrl;
    }

    selectTab(tab: AccountTab): void {
        this.activeTab = tab;
        if (tab === AccountTab.Statistics) void this.loadStatistics();
    }

    ngOnInit(): void {
        this.authStateService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
            this.currentUser = user;
            if (user) {
                this.editUsername = user.username;
                this.editEmail = user.email ?? '';
                this.editAvatar = { avatar: user.avatar, isTaken: false };
                this.avatarPreviewUrl = user.customAvatarPath ? this.supabaseService.getAvatarPublicUrl(user.customAvatarPath) : null;
                this.avatarTouched = false;
            }
        });
        if (this.activeTab === AccountTab.Statistics) void this.loadStatistics();
    }

    async loadStatistics(force = false): Promise<void> {
        if (this.isLoadingStatistics || (!force && this.hasLoadedStatistics)) return;

        this.isLoadingStatistics = true;
        this.statisticsLoadFailed = false;
        try {
            this.statistics = await firstValueFrom(this.userStatisticsService.getStatistics());
            this.hasLoadedStatistics = true;
        } catch {
            this.statisticsLoadFailed = true;
        } finally {
            this.isLoadingStatistics = false;
        }
    }

    onUsernameBlur(): Promise<void> {
        this.usernameCheck = this.checkUsername();
        return this.usernameCheck;
    }

    // Editing after a blur-triggered check left usernameError/usernameAvailable stale (e.g. "taken"
    // and Save disabled) until the next blur, even once the text no longer matches what was checked.
    // Clearing both here keeps Save responsive to every keystroke; the next blur (or a save attempt,
    // which awaits usernameCheck) still re-validates before anything is actually saved.
    onUsernameInput(): void {
        this.usernameError = null;
        this.usernameAvailable = true;
    }

    get isUsernameSaveDisabled(): boolean {
        return this.isSavingUsername || !this.canSaveUsername;
    }

    async saveUsername(): Promise<void> {
        if (this.isSavingUsername || !this.currentUser) return;
        this.isSavingUsername = true;

        try {
            // Always re-checks against the current value instead of awaiting whatever blur last
            // queued: onUsernameInput() clears the stale verdict on every edit without starting a
            // new check itself, so a click right after typing (no blur in between) must still run
            // one here - otherwise an edited, never-checked username could slip through as "available".
            this.usernameCheck = this.checkUsername();
            await this.usernameCheck;
            if (!this.canSaveUsername) return;

            const username = normalizeUsername(this.editUsername);
            await this.supabaseService.updateProfile(this.currentUser.id, { username });
            this.authStateService.setCurrentUser({ ...this.currentUser, username });
            this.chatSession.notifyProfileIdentityChanged();
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        } finally {
            this.isSavingUsername = false;
        }
    }

    private get canSaveUsername(): boolean {
        return !!this.currentUser && this.usernameAvailable && normalizeUsername(this.editUsername) !== this.currentUser.username;
    }

    private async checkUsername(): Promise<void> {
        const version = ++this.usernameCheckVersion;
        const username = normalizeUsername(this.editUsername);
        if (!this.currentUser || username === this.currentUser.username) {
            this.usernameError = null;
            this.usernameAvailable = true;
            return;
        }

        // usernameAvailable keeps its old value while the lookup runs: flipping it now would disable
        // "Enregistrer" between the mousedown that blurred the field and the click. saveUsername() waits
        // for this check anyway.
        this.usernameError = getUsernameFormatError(username);
        if (this.usernameError) {
            this.usernameAvailable = false;
            return;
        }
        // Only re-casing your own name: the one account it would clash with is yours.
        if (isSameUsername(username, this.currentUser.username)) {
            this.usernameAvailable = true;
            return;
        }

        const available = await this.supabaseService.checkUsernameAvailable(username);
        if (version !== this.usernameCheckVersion) return;
        this.usernameAvailable = available;
        this.usernameError = available ? null : AuthMessages.UsernameTaken;
    }

    onEmailBlur(): Promise<void> {
        this.emailCheck = this.checkEmail();
        return this.emailCheck;
    }

    onEmailInput(): void {
        this.emailError = null;
        this.emailAvailable = true;
    }

    get isEmailSaveDisabled(): boolean {
        return this.isSavingEmail || !this.canSaveEmail;
    }

    async saveEmail(): Promise<void> {
        if (this.isSavingEmail || !this.currentUser) return;
        this.isSavingEmail = true;

        try {
            this.emailCheck = this.checkEmail();
            await this.emailCheck;
            if (!this.canSaveEmail) return;

            const email = this.editEmail.trim();
            await this.supabaseService.updateEmail(email);
            this.authStateService.setCurrentUser({ ...this.currentUser, email });
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        } finally {
            this.isSavingEmail = false;
        }
    }

    private get canSaveEmail(): boolean {
        return !!this.currentUser && this.emailAvailable && this.editEmail.trim() !== this.currentUser.email;
    }

    private async checkEmail(): Promise<void> {
        const version = ++this.emailCheckVersion;
        const email = this.editEmail.trim();
        if (!this.currentUser || email === this.currentUser.email) {
            this.emailError = null;
            this.emailAvailable = true;
            return;
        }

        this.emailError = getEmailFormatError(email);
        if (this.emailError) {
            this.emailAvailable = false;
            return;
        }

        const available = await this.supabaseService.checkEmailAvailable(email);
        if (version !== this.emailCheckVersion) return;
        this.emailAvailable = available;
        this.emailError = available ? null : AuthMessages.EmailTaken;
    }

    selectAvatar(avatar: ProfileAvatar): void {
        this.editAvatar = avatar;
        this.avatarTouched = true;
        this.clearAvatarFile();
    }

    onAvatarFileSelected(file: File): void {
        this.editAvatar = null;
        this.avatarTouched = true;
        this.clearAvatarPreview();
        this.avatarFile = file;
        this.avatarPreviewUrl = URL.createObjectURL(file);
    }

    get isAvatarSaveDisabled(): boolean {
        if (!this.currentUser) return true;
        if (this.avatarFile) return false;
        if (!this.avatarTouched || !this.editAvatar) return true;
        // Picking the same predefined avatar the account already falls back to is still a real change
        // when a custom photo is currently active: saving must be able to clear it.
        return this.editAvatar.avatar === this.currentUser.avatar && !this.currentUser.customAvatarPath;
    }

    // The boutique's exclusive profile avatars only show up for the accounts that bought them.
    protected get selectableAvatars(): ProfileAvatar[] {
        return this.avatars.filter((avatar) => this.wallet.canUseAvatar(avatar.avatar));
    }

    protected get nameColorOptions(): { id: string | null; label: string }[] {
        const owned = BOUTIQUE_CATALOG.filter((item) => item.type === 'nameColor' && this.wallet.isOwned(item.id));
        return [{ id: null, label: 'account.nameColorDefault' }, ...owned.map((item) => ({ id: item.id, label: item.name }))];
    }

    async selectNameColor(nameColor: string | null): Promise<void> {
        // Same guard as selectTheme: Enter on the success modal re-clicks this button.
        if ((this.currentUser?.nameColor ?? null) === nameColor) return;

        if (await this.equipment.setNameColor(nameColor)) this.successMessage = AuthMessages.ProfileUpdateSuccess;
        else this.errorMessage = AuthMessages.ProfileUpdateError;
    }

    async saveAvatar(): Promise<void> {
        if (this.isAvatarSaveDisabled || !this.currentUser) return;

        const avatar: AvatarSelection | null = this.avatarFile
            ? { kind: 'uploaded', file: this.avatarFile }
            : this.editAvatar
            ? { kind: 'predefined', avatar: this.editAvatar.avatar }
            : null;
        if (!avatar) return;

        try {
            const changes = await this.supabaseService.updateAvatar(this.currentUser.id, avatar, this.currentUser.customAvatarPath);
            this.avatarFile = null;
            this.avatarTouched = false;
            if (this.avatarPreviewUrl) URL.revokeObjectURL(this.avatarPreviewUrl);
            this.avatarPreviewUrl = changes.customAvatarPath ? this.supabaseService.getAvatarPublicUrl(changes.customAvatarPath) : null;
            this.authStateService.setCurrentUser({ ...this.currentUser, ...changes });
            this.chatSession.notifyProfileIdentityChanged();
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        }
    }

    async selectTheme(theme: ThemeEnum): Promise<void> {
        // Re-selecting the already-active theme must stay a no-op: the success modal keeps focus on
        // this same button, so pressing Enter to dismiss it also re-fires this button's click -
        // without this guard that reopened the modal every time, looping.
        if (this.currentUser?.theme === theme) return;

        try {
            await this.themeService.setTheme(theme);
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        }
    }

    async selectLanguage(language: LanguageEnum): Promise<void> {
        if (this.languageService.current === language) return;

        try {
            await this.languageService.setLanguage(language);
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        }
    }

    private clearAvatarFile(): void {
        this.avatarFile = null;
        this.clearAvatarPreview();
    }

    private clearAvatarPreview(): void {
        if (this.avatarPreviewUrl) URL.revokeObjectURL(this.avatarPreviewUrl);
        this.avatarPreviewUrl = null;
    }

    ngOnDestroy(): void {
        this.clearAvatarPreview();
    }

    get isNewPasswordFieldValid(): boolean {
        return !!this.newPassword && isPasswordValid(this.newPassword);
    }

    get isNewPasswordFieldInvalid(): boolean {
        return !!this.newPassword && !isPasswordValid(this.newPassword);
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
        this.confirmPasswordError = this.confirmPassword === this.newPassword ? null : AuthMessages.PasswordMismatch;
    }

    get isPasswordSaveDisabled(): boolean {
        return !this.isNewPasswordFieldValid || this.confirmPassword !== this.newPassword;
    }

    async savePassword(): Promise<void> {
        if (this.isPasswordSaveDisabled) return;

        try {
            await this.supabaseService.updatePassword(this.newPassword);
            this.newPassword = '';
            this.confirmPassword = '';
            this.successMessage = AuthMessages.ProfileUpdateSuccess;
        } catch (err) {
            this.errorMessage = (err as Error).message;
        }
    }

    async logout(): Promise<void> {
        await this.authStateService.logOut();
        this.router.navigate(['/welcome'], { state: { toast: AuthMessages.LoggedOut } });
    }

    openDeleteDialog(): void {
        this.showDeleteDialog = true;
    }

    cancelDelete(): void {
        this.showDeleteDialog = false;
    }

    async confirmDelete(): Promise<void> {
        this.showDeleteDialog = false;
        this.isDeleting = true;

        try {
            const session = await this.supabaseService.getSession();
            // Deleting the profile ends its session lease on purpose: the server's next heartbeat would
            // otherwise report it expired or taken over, beating "account deleted" to the welcome page.
            this.sessionPresence.stop();
            await this.supabaseService.softDeleteOwnProfile();

            if (session) {
                await firstValueFrom(this.supabaseService.finalizeAccountDeletion(session.access_token));
            }

            await this.supabaseService.signOut();
            this.authStateService.setCurrentUser(null);
            this.router.navigate(['/welcome'], { state: { toast: AuthMessages.AccountDeleted } });
        } catch (err) {
            this.errorMessage = (err as Error).message;
            this.isDeleting = false;
        }
    }
}
