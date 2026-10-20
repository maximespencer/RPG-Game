import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { SignupPageComponent } from './signup-page.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('SignupPageComponent', () => {
    let component: SignupPageComponent;
    let fixture: ComponentFixture<SignupPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);
        supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['checkEmailAvailable', 'checkUsernameAvailable', 'signUpWithProfile']);

        await TestBed.configureTestingModule({
            imports: [SignupPageComponent],
            providers: [
                provideTranslateService(),
                { provide: Router, useValue: routerSpy },
                { provide: SupabaseService, useValue: supabaseServiceSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SignupPageComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should keep the form invalid until every field is valid', async () => {
        expect(component.isFormValid).toBeFalse();

        component.email = 'a@b.com';
        supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
        await component.onEmailBlur();

        component.username = 'newPlayer';
        supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
        await component.onUsernameBlur();

        component.password = 'Password123!';
        component.confirmPassword = 'Password123!';
        component.validateConfirmPassword();

        expect(component.isFormValid).toBeFalse(); // no avatar selected yet

        component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
        expect(component.isFormValid).toBeTrue();
    });

    it('should keep the form invalid when a password requirement is unmet (e.g. no special character)', () => {
        component.password = 'Password123';
        expect(component.isFormValid).toBeFalse();
    });

    it('should keep the form invalid and show an error when passwords do not match', () => {
        component.password = 'Password123!';
        component.confirmPassword = 'somethingElse';
        component.validateConfirmPassword();

        expect(component.confirmPasswordError).toBe(AuthMessages.PasswordMismatch);
        expect(component.isFormValid).toBeFalse();
    });

    it('should show UsernameTaken and keep the form invalid when the username is already used', async () => {
        component.username = 'takenName';
        supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(false);

        await component.onUsernameBlur();

        expect(component.usernameError).toBe(AuthMessages.UsernameTaken);
        expect(component.isFormValid).toBeFalse();
    });

    it('should reject a malformed email without calling the server', async () => {
        component.email = 'not-an-email';

        await component.onEmailBlur();

        expect(component.emailError).toBe(AuthMessages.EmailInvalid);
        expect(supabaseServiceSpy.checkEmailAvailable).not.toHaveBeenCalled();
    });

    it('should sign up and navigate to the login page on submit', async () => {
        component.email = 'a@b.com';
        component.username = 'newPlayer';
        component.password = 'Password123!';
        component.confirmPassword = 'Password123!';
        component.selectAvatar({ avatar: ProfileAvatarEnum.Profile2, isTaken: false });
        supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
        supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
        await component.onEmailBlur();
        await component.onUsernameBlur();

        supabaseServiceSpy.signUpWithProfile.and.resolveTo('user-1');

        await component.submit();

        expect(supabaseServiceSpy.signUpWithProfile).toHaveBeenCalledWith('a@b.com', 'Password123!', 'newPlayer', {
            kind: 'predefined',
            avatar: ProfileAvatarEnum.Profile2,
        });
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/login']);
    });

    it('should treat a picked file as a valid avatar and clear the predefined choice', () => {
        component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
        const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });

        component.onAvatarFileSelected(file);

        expect(component.selectedAvatar).toBeNull();
        expect(component.avatarFile).toBe(file);
        expect(component.avatarPreviewUrl).toBeTruthy();
    });

    it('should sign up with the uploaded file when one was picked instead of a predefined avatar', async () => {
        component.email = 'a@b.com';
        component.username = 'newPlayer';
        component.password = 'Password123!';
        component.confirmPassword = 'Password123!';
        const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
        component.onAvatarFileSelected(file);
        supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
        supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
        await component.onEmailBlur();
        await component.onUsernameBlur();
        supabaseServiceSpy.signUpWithProfile.and.resolveTo('user-1');

        await component.submit();

        expect(supabaseServiceSpy.signUpWithProfile).toHaveBeenCalledWith('a@b.com', 'Password123!', 'newPlayer', { kind: 'uploaded', file });
    });

    it('should surface the signup error and re-enable submission on failure', async () => {
        component.email = 'a@b.com';
        component.username = 'newPlayer';
        component.password = 'Password123!';
        component.confirmPassword = 'Password123!';
        component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
        supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
        supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
        await component.onEmailBlur();
        await component.onUsernameBlur();

        supabaseServiceSpy.signUpWithProfile.and.rejectWith(new Error(AuthMessages.EmailTaken));

        await component.submit();

        expect(component.errorMessage).toBe(AuthMessages.EmailTaken);
        expect(component.isSubmitting).toBeFalse();
    });

    describe('username normalization', () => {
        it('should treat a whitespace-only username as empty', async () => {
            component.username = '     ';
            await component.onUsernameBlur();
            expect(component.usernameError).toBe(AuthMessages.UsernameRequired);
            expect(supabaseServiceSpy.checkUsernameAvailable).not.toHaveBeenCalled();
        });

        it('should count the length without the surrounding whitespace', async () => {
            component.username = '  ab  ';
            await component.onUsernameBlur();
            expect(component.usernameError).toBe(AuthMessages.UsernameTooShort);
        });

        it('should reject whitespace inside the username', async () => {
            component.username = 'a b';
            await component.onUsernameBlur();
            expect(component.usernameError).toBe(AuthMessages.UsernameHasWhitespace);
        });

        it('should check availability of, and sign up with, the trimmed username', async () => {
            component.email = '  a@b.com ';
            supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
            await component.onEmailBlur();
            component.username = '  Player  ';
            supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
            await component.onUsernameBlur();
            component.password = 'Password123!';
            component.confirmPassword = 'Password123!';
            component.selectAvatar({ avatar: ProfileAvatarEnum.Profile1, isTaken: false });
            supabaseServiceSpy.signUpWithProfile.and.resolveTo('id');

            await component.submit();

            expect(supabaseServiceSpy.checkUsernameAvailable).toHaveBeenCalledWith('Player');
            expect(supabaseServiceSpy.checkEmailAvailable).toHaveBeenCalledWith('a@b.com');
            expect(supabaseServiceSpy.signUpWithProfile).toHaveBeenCalledWith('a@b.com', 'Password123!', 'Player', {
                kind: 'predefined',
                avatar: ProfileAvatarEnum.Profile1,
            });
        });

        // Regression: an older, slower lookup used to overwrite the answer for what is in the field now.
        it('should ignore an availability answer for a username the user has since changed', async () => {
            let answerFirst!: (available: boolean) => void;
            supabaseServiceSpy.checkUsernameAvailable.and.returnValues(
                new Promise<boolean>((resolve) => (answerFirst = resolve)),
                Promise.resolve(false),
            );

            component.username = 'freeName';
            const first = component.onUsernameBlur();
            component.username = 'takenName';
            await component.onUsernameBlur();
            answerFirst(true);
            await first;

            expect(component.usernameError).toBe(AuthMessages.UsernameTaken);
            expect(component.usernameAvailable).toBeFalse();
        });
    });
});
