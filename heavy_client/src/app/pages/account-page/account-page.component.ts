import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { DeleteAccountDialogComponent } from '@app/components/delete-account-dialog/delete-account-dialog.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { PasswordChecklistComponent } from '@app/components/password-checklist/password-checklist.component';
import { ProfilePictureSelectorComponent } from '@app/components/profile-picture-selector/profile-picture-selector.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { getUsernameFormatError, isSameUsername, normalizeUsername } from '@app/utils/username.util';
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
    NoWhitespaceDirective,
  ],
  templateUrl: './account-page.component.html',
  styleUrl: './account-page.component.scss',
})
export class AccountPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  protected readonly avatars: Avatar[] = Object.values(AvatarEnum).map((avatar) => ({ avatar, isTaken: false }));
  protected readonly alertType = AlertType;
  protected readonly accountTab = AccountTab;

  activeTab: AccountTab = AccountTab.Profile;

  currentUser: UserProfile | null = null;

  editUsername = '';
  usernameError: string | null = null;
  isSavingUsername = false;
  private usernameAvailable = true;
  private usernameCheckVersion = 0;
  // The latest blur check. Clicking "Enregistrer" blurs the field first, so the save has to wait for
  // this verdict instead of acting on the one from before the edit.
  private usernameCheck: Promise<void> = Promise.resolve();

  editAvatar: Avatar | null = null;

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
      }
    });
  }

  onUsernameBlur(): Promise<void> {
    this.usernameCheck = this.checkUsername();
    return this.usernameCheck;
  }

  get isUsernameSaveDisabled(): boolean {
    return this.isSavingUsername || !this.canSaveUsername;
  }

  async saveUsername(): Promise<void> {
    if (this.isSavingUsername || !this.currentUser) return;
    this.isSavingUsername = true;

    try {
      await this.usernameCheck;
      if (!this.canSaveUsername) return;

      const username = normalizeUsername(this.editUsername);
      await this.supabaseService.updateProfile(this.currentUser.id, { username });
      this.authStateService.setCurrentUser({ ...this.currentUser, username });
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

  selectAvatar(avatar: Avatar): void {
    this.editAvatar = avatar;
  }

  get isAvatarSaveDisabled(): boolean {
    return !this.currentUser || !this.editAvatar || this.editAvatar.avatar === this.currentUser.avatar;
  }

  async saveAvatar(): Promise<void> {
    if (this.isAvatarSaveDisabled || !this.currentUser || !this.editAvatar) return;

    try {
      await this.supabaseService.updateProfile(this.currentUser.id, { avatar: this.editAvatar.avatar });
      this.authStateService.setCurrentUser({ ...this.currentUser, avatar: this.editAvatar.avatar });
      this.successMessage = AuthMessages.ProfileUpdateSuccess;
    } catch (err) {
      this.errorMessage = (err as Error).message;
    }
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
