/* eslint-disable max-lines */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AccountProfileSectionComponent } from '@app/components/account-profile-section/account-profile-section.component';
import { AccountSecuritySectionComponent } from '@app/components/account-security-section/account-security-section.component';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { EquipmentService } from '@app/services/equipment/equipment.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { Session } from '@supabase/supabase-js';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AccountPageComponent } from './account-page.component';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';

describe('AccountPageComponent', () => {
    let component: AccountPageComponent;
    let fixture: ComponentFixture<AccountPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
    let sessionPresenceSpy: jasmine.SpyObj<SessionPresenceService>;
    let authStateSpy: jasmine.SpyObj<AuthStateService>;
    let userStatisticsServiceSpy: jasmine.SpyObj<UserStatisticsService>;
    let chatSessionSpy: jasmine.SpyObj<ChatSessionService>;
    let currentUser$: BehaviorSubject<UserProfile | null>;

    const mockProfile: UserProfile = {
        id: 'user-1',
        username: 'Player',
        email: 'player@example.test',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };
    // eslint-disable-next-line @typescript-eslint/naming-convention -- field name comes from Supabase's Session type
    const mockSession = { user: { id: 'user-1' }, access_token: 'token-123' } as unknown as Session;

    let equipmentSpy: jasmine.SpyObj<EquipmentService>;
    // Owns one exclusive profile avatar (Profile13) and one color (gold).
    const walletStub = {
        isOwned: (itemId: string) => itemId === 'profile-avatar-golden' || itemId === 'name-color-gold',
        canUseAvatar: (avatar: string) =>
            ![ProfileAvatarEnum.Profile14, ProfileAvatarEnum.Profile15, ProfileAvatarEnum.Profile16].includes(avatar as ProfileAvatarEnum),
    };

    beforeEach(async () => {
        equipmentSpy = jasmine.createSpyObj('EquipmentService', ['setNameColor']);
        equipmentSpy.setNameColor.and.resolveTo(true);
        // LanguageService persists to real localStorage, which Karma keeps across tests in the same
        // browser session - without this, a language picked in one test would leak into the next.
        localStorage.removeItem('app-language');
        currentUser$ = new BehaviorSubject<UserProfile | null>(mockProfile);
        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
        routerSpy.getCurrentNavigation.and.returnValue(null);
        supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', [
            'checkUsernameAvailable',
            'updateProfile',
            'updateAvatar',
            'getAvatarPublicUrl',
            'updatePassword',
            'checkEmailAvailable',
            'updateEmail',
            'signOut',
            'getSession',
            'softDeleteOwnProfile',
            'finalizeAccountDeletion',
        ]);
        supabaseServiceSpy.getAvatarPublicUrl.and.callFake((path: string) => `https://storage.example.test/avatars/${path}`);
        authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser', 'logOut'], { currentUser$ });
        authStateSpy.logOut.and.resolveTo();
        userStatisticsServiceSpy = jasmine.createSpyObj('UserStatisticsService', ['getStatistics']);
        chatSessionSpy = jasmine.createSpyObj('ChatSessionService', ['notifyProfileIdentityChanged']);
        userStatisticsServiceSpy.getStatistics.and.returnValue(
            of([
                { mode: 'classic', gamesPlayed: 4, gamesWon: 2, averageGameLengthSeconds: 125 },
                { mode: 'ctf', gamesPlayed: 3, gamesWon: 1, averageGameLengthSeconds: 3661 },
            ]),
        );

        sessionPresenceSpy = jasmine.createSpyObj('SessionPresenceService', ['stop']);

        await TestBed.configureTestingModule({
            imports: [AccountPageComponent],
            providers: [
                { provide: Router, useValue: routerSpy },
                { provide: SupabaseService, useValue: supabaseServiceSpy },
                { provide: AuthStateService, useValue: authStateSpy },
                { provide: UserStatisticsService, useValue: userStatisticsServiceSpy },
                { provide: ChatSessionService, useValue: chatSessionSpy },
                { provide: WalletStoreService, useValue: walletStub },
                { provide: EquipmentService, useValue: equipmentSpy },
                { provide: SessionPresenceService, useValue: sessionPresenceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AccountPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create and pre-fill the form from the current user', () => {
        expect(component).toBeTruthy();
        expect(component.editUsername).toBe('Player');
        expect(component.editEmail).toBe('player@example.test');
        expect(component.editAvatar?.avatar).toBe(ProfileAvatarEnum.Profile1);
    });

    describe('boutique items', () => {
        it('only offers the exclusive profile avatars the account bought', () => {
            const offered = component['selectableAvatars'].map((avatar) => avatar.avatar);

            expect(offered).toContain(ProfileAvatarEnum.Profile1);
            expect(offered).toContain(ProfileAvatarEnum.Profile13);
            expect(offered).not.toContain(ProfileAvatarEnum.Profile14);
        });

        it('offers the default color and the bought ones', () => {
            expect(component['nameColorOptions'].map((option) => option.id)).toEqual([null, 'name-color-gold']);
        });

        it('equips the chosen color', async () => {
            await component.selectNameColor('name-color-gold');

            expect(equipmentSpy.setNameColor).toHaveBeenCalledWith('name-color-gold');
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });

        it('does nothing when the color is already worn', async () => {
            await component.selectNameColor(null);

            expect(equipmentSpy.setNameColor).not.toHaveBeenCalled();
        });

        it('says so when the color could not be saved', async () => {
            equipmentSpy.setNameColor.and.resolveTo(false);

            await component.selectNameColor('name-color-gold');

            expect(component.errorMessage).toBe(AuthMessages.ProfileUpdateError);
        });
    });

    describe('tabs', () => {
        it('should default to the profile tab', () => {
            expect(component.activeTab).toBe(AccountTab.Profile);
        });

        it('should switch the active tab when selectTab is called', () => {
            component.selectTab(AccountTab.Statistics);
            expect(component.activeTab).toBe(AccountTab.Statistics);

            component.selectTab(AccountTab.Security);
            expect(component.activeTab).toBe(AccountTab.Security);

            component.selectTab(AccountTab.Account);
            expect(component.activeTab).toBe(AccountTab.Account);
        });

        it('should open on the tab requested by router navigation state', () => {
            routerSpy.getCurrentNavigation.and.returnValue({ extras: { state: { tab: AccountTab.Preferences } } } as never);

            const deepLinked = TestBed.createComponent(AccountPageComponent).componentInstance;

            expect(deepLinked.activeTab).toBe(AccountTab.Preferences);
        });

        it('should go back home by default', () => {
            expect(component.returnPath).toBe('/home');
        });

        it('should go back to the page it was opened from', () => {
            routerSpy.getCurrentNavigation.and.returnValue({ extras: { state: { returnUrl: '/character/map-1' } } } as never);

            const opened = TestBed.createComponent(AccountPageComponent).componentInstance;

            expect(opened.returnPath).toBe('/character/map-1');
        });
    });

    describe('section wiring', () => {
        it('should keep profile edits and validation in the parent state', () => {
            component.usernameError = AuthMessages.UsernameTaken;
            fixture.detectChanges();
            const profileSection = fixture.debugElement.query(By.directive(AccountProfileSectionComponent))
                .componentInstance as AccountProfileSectionComponent;

            profileSection.usernameChanged.emit('NewName');

            expect(component.editUsername).toBe('NewName');
            expect(component.usernameError).toBeNull();

            component.emailError = AuthMessages.EmailTaken;
            fixture.detectChanges();
            profileSection.emailChanged.emit('new@example.test');

            expect(component.editEmail).toBe('new@example.test');
            expect(component.emailError).toBeNull();
        });

        it('should keep password validation in the parent state', () => {
            component.selectTab(AccountTab.Security);
            fixture.detectChanges();
            const securitySection = fixture.debugElement.query(By.directive(AccountSecuritySectionComponent))
                .componentInstance as AccountSecuritySectionComponent;

            securitySection.newPasswordChanged.emit('Valid123!');
            securitySection.confirmPasswordChanged.emit('Valid123!');

            expect(component.newPassword).toBe('Valid123!');
            expect(component.confirmPassword).toBe('Valid123!');
            expect(component.confirmPasswordError).toBeNull();
            expect(component.isPasswordSaveDisabled).toBeFalse();
        });
    });

    describe('username editing', () => {
        it('should disable save when the username is unchanged', () => {
            expect(component.isUsernameSaveDisabled).toBeTrue();
        });

        it('should keep save disabled and show UsernameTaken when the new name is unavailable', async () => {
            component.editUsername = 'TakenName';
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(false);

            await component.onUsernameBlur();

            expect(component.usernameError).toBe(AuthMessages.UsernameTaken);
            expect(component.isUsernameSaveDisabled).toBeTrue();
        });

        it('should clear a stale UsernameTaken error and re-enable save on edit', async () => {
            component.editUsername = 'TakenName';
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(false);
            await component.onUsernameBlur();
            expect(component.isUsernameSaveDisabled).toBeTrue();
            component.editUsername = 'TakenNameX';
            component.onUsernameInput();
            expect(component.usernameError).toBeNull();
            expect(component.isUsernameSaveDisabled).toBeFalse();
        });

        it('should save the new username and update auth state', async () => {
            component.editUsername = 'NewName';
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
            await component.onUsernameBlur();

            supabaseServiceSpy.updateProfile.and.resolveTo();
            await component.saveUsername();

            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledWith('user-1', { username: 'NewName' });
            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith({ ...mockProfile, username: 'NewName' });
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });
    });

    describe('email editing', () => {
        it('should disable save when the email is unchanged', () => {
            expect(component.isEmailSaveDisabled).toBeTrue();
        });

        it('should keep save disabled and show EmailTaken when the new address is unavailable', async () => {
            component.editEmail = 'taken@example.test';
            supabaseServiceSpy.checkEmailAvailable.and.resolveTo(false);

            await component.onEmailBlur();

            expect(component.emailError).toBe(AuthMessages.EmailTaken);
            expect(component.isEmailSaveDisabled).toBeTrue();
        });

        it('should reject an invalid email format without checking availability', async () => {
            component.editEmail = 'not-an-email';

            await component.onEmailBlur();

            expect(component.emailError).toBe(AuthMessages.EmailInvalid);
            expect(supabaseServiceSpy.checkEmailAvailable).not.toHaveBeenCalled();
        });

        it('should clear a stale EmailTaken error and re-enable save on edit', async () => {
            component.editEmail = 'taken@example.test';
            supabaseServiceSpy.checkEmailAvailable.and.resolveTo(false);
            await component.onEmailBlur();
            expect(component.isEmailSaveDisabled).toBeTrue();
            component.editEmail = 'available@example.test';
            component.onEmailInput();
            expect(component.emailError).toBeNull();
            expect(component.isEmailSaveDisabled).toBeFalse();
        });

        it('should save the new email and update auth state', async () => {
            component.editEmail = 'new@example.test';
            supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
            await component.onEmailBlur();

            supabaseServiceSpy.updateEmail.and.resolveTo();
            await component.saveEmail();

            expect(supabaseServiceSpy.updateEmail).toHaveBeenCalledWith('new@example.test');
            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith({ ...mockProfile, email: 'new@example.test' });
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });

        it('should save the trimmed email', async () => {
            supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
            supabaseServiceSpy.updateEmail.and.resolveTo();
            component.editEmail = '  new@example.test  ';
            void component.onEmailBlur();
            await component.saveEmail();
            expect(supabaseServiceSpy.updateEmail).toHaveBeenCalledWith('new@example.test');
        });
    });

    describe('avatar editing', () => {
        it('should disable save when the predefined avatar is unchanged', () => {
            expect(component.isAvatarSaveDisabled).toBeTrue();
        });

        it('should preview the custom photo on load when the account has one', () => {
            currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
            expect(component.avatarPreviewUrl).toBe('https://storage.example.test/avatars/user-1/avatar.jpg');
        });

        it('should have no preview on load when the account only has a predefined avatar', () => {
            expect(component.avatarPreviewUrl).toBeNull();
        });

        it('should keep save disabled on load when the account has a custom photo and nothing was picked yet', () => {
            currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
            expect(component.isAvatarSaveDisabled).toBeTrue();
        });

        it('should enable save when a different predefined avatar is picked', () => {
            component.selectAvatar({ avatar: ProfileAvatarEnum.Profile3, isTaken: false });
            expect(component.isAvatarSaveDisabled).toBeFalse();
        });

        it('should enable save for the current fallback avatar when a custom photo is active', () => {
            currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
            component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
            expect(component.isAvatarSaveDisabled).toBeFalse();
        });

        it('should save a predefined avatar and update auth state', async () => {
            component.selectAvatar({ avatar: ProfileAvatarEnum.Profile3, isTaken: false });
            supabaseServiceSpy.updateAvatar.and.resolveTo({ avatar: ProfileAvatarEnum.Profile3, customAvatarPath: null });

            await component.saveAvatar();

            const picked = { kind: 'predefined' as const, avatar: ProfileAvatarEnum.Profile3 };
            expect(supabaseServiceSpy.updateAvatar).toHaveBeenCalledWith('user-1', picked, undefined);
            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith({ ...mockProfile, avatar: ProfileAvatarEnum.Profile3, customAvatarPath: null });
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });

        it('should enable save and clear the predefined pick once a file is chosen', () => {
            const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
            component.onAvatarFileSelected(file);

            expect(component.editAvatar).toBeNull();
            expect(component.isAvatarSaveDisabled).toBeFalse();
        });

        it('should save an uploaded photo, passing along any existing custom path to replace', async () => {
            currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
            const file = new File(['data'], 'photo.png', { type: 'image/png' });
            component.onAvatarFileSelected(file);
            supabaseServiceSpy.updateAvatar.and.resolveTo({ customAvatarPath: 'user-1/avatar.png' });

            await component.saveAvatar();

            expect(supabaseServiceSpy.updateAvatar).toHaveBeenCalledWith('user-1', { kind: 'uploaded', file }, 'user-1/avatar.jpg');
            expect(component.avatarFile).toBeNull();
            // Re-derived from the saved profile via the currentUser$ subscription, not left blank.
            expect(component.avatarPreviewUrl).toBe('https://storage.example.test/avatars/user-1/avatar.png');
        });

        it('should clear the preview after reverting to a predefined avatar', async () => {
            currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
            component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
            supabaseServiceSpy.updateAvatar.and.resolveTo({ avatar: ProfileAvatarEnum.Profile1, customAvatarPath: null });

            await component.saveAvatar();

            expect(component.avatarPreviewUrl).toBeNull();
            expect(component.isAvatarSaveDisabled).toBeTrue();
        });

        it('should surface the error and keep the picked file when saving fails', async () => {
            const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
            component.onAvatarFileSelected(file);
            supabaseServiceSpy.updateAvatar.and.rejectWith(new Error(AuthMessages.AvatarUploadError));

            await component.saveAvatar();

            expect(component.errorMessage).toBe(AuthMessages.AvatarUploadError);
            expect(component.avatarFile).toBe(file);
        });
    });

    describe('password editing', () => {
        it('should mark the new password field invalid when it does not meet all requirements', () => {
            component.newPassword = 'short';
            expect(component.isNewPasswordFieldValid).toBeFalse();
            expect(component.isNewPasswordFieldInvalid).toBeTrue();
        });

        it('should mark the new password field valid once it meets all requirements', () => {
            component.newPassword = 'Valid123!';
            expect(component.isNewPasswordFieldValid).toBeTrue();
            expect(component.isNewPasswordFieldInvalid).toBeFalse();
        });

        it('should show PasswordMismatch when the confirmation does not match the new password', () => {
            component.newPassword = 'Valid123!';
            component.confirmPassword = 'Different123!';
            component.validateConfirmPassword();
            expect(component.confirmPasswordError).toBe(AuthMessages.PasswordMismatch);
        });

        it('should clear the mismatch error once the confirmation matches the new password', () => {
            component.newPassword = 'Valid123!';
            component.confirmPassword = 'Valid123!';
            component.validateConfirmPassword();
            expect(component.confirmPasswordError).toBeNull();
        });

        it('should disable save until the new password is valid and confirmed', () => {
            expect(component.isPasswordSaveDisabled).toBeTrue();

            component.newPassword = 'short';
            component.confirmPassword = 'short';
            expect(component.isPasswordSaveDisabled).toBeTrue();

            component.newPassword = 'Valid123!';
            component.confirmPassword = '';
            expect(component.isPasswordSaveDisabled).toBeTrue();

            component.confirmPassword = 'Valid123!';
            expect(component.isPasswordSaveDisabled).toBeFalse();
        });

        it('should update the password and clear both fields on success', async () => {
            component.newPassword = 'Valid123!';
            component.confirmPassword = 'Valid123!';
            supabaseServiceSpy.updatePassword.and.resolveTo();

            await component.savePassword();

            expect(supabaseServiceSpy.updatePassword).toHaveBeenCalledWith('Valid123!');
            expect(component.newPassword).toBe('');
            expect(component.confirmPassword).toBe('');
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });
    });

    describe('theme preferences', () => {
        it('applies the choice locally and persists it on the account', async () => {
            supabaseServiceSpy.updateProfile.and.resolveTo();

            await component.selectTheme(ThemeEnum.Light);

            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ theme: ThemeEnum.Light }));
            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledWith('user-1', { theme: ThemeEnum.Light });
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });

        it('surfaces an error and reverts when the account write fails', async () => {
            supabaseServiceSpy.updateProfile.and.rejectWith(new Error(AuthMessages.ProfileUpdateError));

            await component.selectTheme(ThemeEnum.Light);

            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ theme: ThemeEnum.Dark }));
            expect(component.errorMessage).toBe(AuthMessages.ProfileUpdateError);
        });

        it('re-selecting the already-active theme is a no-op and does not reopen the success modal', async () => {
            // The success modal keeps focus on the option just clicked, so pressing Enter to dismiss it
            // also re-fires that button's click - this must not persist again or reopen the modal.
            await component.selectTheme(ThemeEnum.Dark);

            expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
            expect(supabaseServiceSpy.updateProfile).not.toHaveBeenCalled();
            expect(component.successMessage).toBeNull();
        });
    });

    describe('language preferences', () => {
        it('applies the choice locally and persists it on the account', async () => {
            supabaseServiceSpy.updateProfile.and.resolveTo();

            await component.selectLanguage(LanguageEnum.English);

            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ language: LanguageEnum.English }));
            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledWith('user-1', { language: LanguageEnum.English });
            expect(component.successMessage).toBe(AuthMessages.ProfileUpdateSuccess);
        });

        it('surfaces an error and reverts when the account write fails', async () => {
            supabaseServiceSpy.updateProfile.and.rejectWith(new Error(AuthMessages.ProfileUpdateError));

            await component.selectLanguage(LanguageEnum.English);

            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ language: LanguageEnum.French }));
            expect(component.errorMessage).toBe(AuthMessages.ProfileUpdateError);
        });

        it('re-selecting the already-active language is a no-op', async () => {
            await component.selectLanguage(LanguageEnum.French);

            expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
            expect(supabaseServiceSpy.updateProfile).not.toHaveBeenCalled();
            expect(component.successMessage).toBeNull();
        });
    });

    describe('logout', () => {
        it('should log out through AuthStateService and navigate to /welcome with a toast', async () => {
            await component.logout();

            expect(authStateSpy.logOut).toHaveBeenCalled();
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/welcome'], jasmine.objectContaining({ state: { toast: AuthMessages.LoggedOut } }));
        });
    });

    describe('account deletion', () => {
        it('should soft-delete, finalize on the server, sign out and redirect on confirm', async () => {
            supabaseServiceSpy.getSession.and.resolveTo(mockSession);
            supabaseServiceSpy.softDeleteOwnProfile.and.resolveTo();
            supabaseServiceSpy.finalizeAccountDeletion.and.returnValue(of(undefined));
            supabaseServiceSpy.signOut.and.resolveTo();

            component.openDeleteDialog();
            expect(component.showDeleteDialog).toBeTrue();

            await component.confirmDelete();

            expect(component.showDeleteDialog).toBeFalse();
            expect(supabaseServiceSpy.softDeleteOwnProfile).toHaveBeenCalled();
            // Stopped first: the lease the deletion ends must not be reported expired or taken over (#122).
            expect(sessionPresenceSpy.stop).toHaveBeenCalledBefore(supabaseServiceSpy.softDeleteOwnProfile);
            expect(supabaseServiceSpy.finalizeAccountDeletion).toHaveBeenCalledWith('token-123');
            expect(supabaseServiceSpy.signOut).toHaveBeenCalled();
            expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(null);
            expect(routerSpy.navigate).toHaveBeenCalledWith(
                ['/welcome'],
                jasmine.objectContaining({ state: { toast: AuthMessages.AccountDeleted } }),
            );
        });

        it('should surface an error and stop the deleting state if the server finalize step fails', async () => {
            supabaseServiceSpy.getSession.and.resolveTo(mockSession);
            supabaseServiceSpy.softDeleteOwnProfile.and.resolveTo();
            supabaseServiceSpy.finalizeAccountDeletion.and.returnValue(throwError(() => new Error(AuthMessages.DeleteGenericError)));

            await component.confirmDelete();

            expect(component.errorMessage).toBe(AuthMessages.DeleteGenericError);
            expect(component.isDeleting).toBeFalse();
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });

        it('should close the dialog without deleting on cancel', () => {
            component.openDeleteDialog();
            component.cancelDelete();
            expect(component.showDeleteDialog).toBeFalse();
            expect(supabaseServiceSpy.softDeleteOwnProfile).not.toHaveBeenCalled();
        });
    });

    describe('username editing races and normalization', () => {
        // Regression: clicking "Enregistrer" straight from the field saved before the blur check answered.
        it('should wait for the pending blur check before saving', async () => {
            let answer!: (available: boolean) => void;
            supabaseServiceSpy.checkUsernameAvailable.and.returnValue(new Promise<boolean>((resolve) => (answer = resolve)));
            supabaseServiceSpy.updateProfile.and.resolveTo();

            component.editUsername = 'TakenName';
            void component.onUsernameBlur();
            const save = component.saveUsername();
            answer(false);
            await save;

            expect(supabaseServiceSpy.updateProfile).not.toHaveBeenCalled();
            expect(component.usernameError).toBe(AuthMessages.UsernameTaken);
        });

        it('should never save a whitespace-only or space-containing username', async () => {
            for (const value of ['   ', 'a b c']) {
                component.editUsername = value;
                void component.onUsernameBlur();
                await component.saveUsername();
            }
            expect(supabaseServiceSpy.updateProfile).not.toHaveBeenCalled();
            expect(supabaseServiceSpy.checkUsernameAvailable).not.toHaveBeenCalled();
        });

        it('should save the trimmed username', async () => {
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
            supabaseServiceSpy.updateProfile.and.resolveTo();
            component.editUsername = '  NewName  ';
            void component.onUsernameBlur();
            await component.saveUsername();
            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledWith('user-1', { username: 'NewName' });
        });

        it('should send a single update for a double click on save', async () => {
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
            supabaseServiceSpy.updateProfile.and.resolveTo();
            component.editUsername = 'NewName';
            void component.onUsernameBlur();
            await Promise.all([component.saveUsername(), component.saveUsername()]);
            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledTimes(1);
        });

        it('should let users re-case their own username without an availability lookup', async () => {
            supabaseServiceSpy.updateProfile.and.resolveTo();
            component.editUsername = mockProfile.username.toUpperCase();
            void component.onUsernameBlur();
            await component.saveUsername();
            expect(supabaseServiceSpy.checkUsernameAvailable).not.toHaveBeenCalled();
            expect(supabaseServiceSpy.updateProfile).toHaveBeenCalledWith('user-1', { username: mockProfile.username.toUpperCase() });
        });
    });
});
