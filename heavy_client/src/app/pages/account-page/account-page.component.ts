import { Component, DestroyRef, inject, OnDestroy, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { DeleteAccountDialogComponent } from '@app/components/delete-account-dialog/delete-account-dialog.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { PasswordChecklistComponent } from '@app/components/password-checklist/password-checklist.component';
import { ProfilePictureSelectorComponent } from '@app/components/profile-picture-selector/profile-picture-selector.component';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@app/consts/auth-consts';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AvatarSelection } from '@app/interfaces/avatar-selection.interface';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-account-page',
  imports: [
    FormsModule,
    ProfilePictureSelectorComponent,
    AlertModalComponent,
    DeleteAccountDialogComponent,
    PageHeaderComponent,
    PasswordChecklistComponent,
  ],
  templateUrl: './account-page.component.html',
  styleUrl: './account-page.component.scss',
})
export class AccountPageComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly avatars: Avatar[] = Object.values(AvatarEnum).map((avatar) => ({ avatar, isTaken: false }));
  protected readonly alertType = AlertType;
  protected readonly accountTab = AccountTab;

  activeTab: AccountTab = AccountTab.Profile;

  currentUser: UserProfile | null = null;

  editUsername = '';
  usernameError: string | null = null;
  private usernameAvailable = true;

  editAvatar: Avatar | null = null;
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
    private readonly router: Router,
  ) {}

  selectTab(tab: AccountTab): void {
    this.activeTab = tab;
  }

  ngOnInit(): void {
    this.authStateService.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((user) => {
      this.currentUser = user;
      if (user) {
        this.editUsername = user.username;
        this.editAvatar = { avatar: user.avatar, isTaken: false };
        this.avatarPreviewUrl = user.customAvatarPath ? this.supabaseService.getAvatarPublicUrl(user.customAvatarPath) : null;
        this.avatarTouched = false;
      }
    });
  }

  async onUsernameBlur(): Promise<void> {
    if (!this.currentUser || this.editUsername === this.currentUser.username) {
      this.usernameError = null;
      this.usernameAvailable = true;
      return;
    }
    if (this.editUsername.length < USERNAME_MIN_LENGTH) {
      this.usernameError = AuthMessages.UsernameTooShort;
      this.usernameAvailable = false;
      return;
    }
    if (this.editUsername.length > USERNAME_MAX_LENGTH) {
      this.usernameError = AuthMessages.UsernameTooLong;
      this.usernameAvailable = false;
      return;
    }

    const available = await this.supabaseService.checkUsernameAvailable(this.editUsername);
    this.usernameAvailable = available;
    this.usernameError = available ? null : AuthMessages.UsernameTaken;
  }

  get isUsernameSaveDisabled(): boolean {
    return !this.currentUser || !this.usernameAvailable || this.editUsername === this.currentUser.username;
  }

  async saveUsername(): Promise<void> {
    if (this.isUsernameSaveDisabled || !this.currentUser) return;

    try {
      await this.supabaseService.updateProfile(this.currentUser.id, { username: this.editUsername });
      this.authStateService.setCurrentUser({ ...this.currentUser, username: this.editUsername });
      this.successMessage = AuthMessages.ProfileUpdateSuccess;
    } catch (err) {
      this.errorMessage = (err as Error).message;
    }
  }

  selectAvatar(avatar: Avatar): void {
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
    await this.supabaseService.signOut();
    this.authStateService.setCurrentUser(null);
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
