import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { SignupPageComponent } from './signup-page.component';

describe('SignupPageComponent', () => {
  let component: SignupPageComponent;
  let fixture: ComponentFixture<SignupPageComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
  let authStateSpy: jasmine.SpyObj<AuthStateService>;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['checkEmailAvailable', 'checkUsernameAvailable', 'signUpWithProfile']);
    authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser']);

    await TestBed.configureTestingModule({
      imports: [SignupPageComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: SupabaseService, useValue: supabaseServiceSpy },
        { provide: AuthStateService, useValue: authStateSpy },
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

    component.selectAvatar({ avatar: AvatarEnum.Avatar1, isTaken: false });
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

  it('should sign up, create the profile, set the current user and navigate home on submit', async () => {
    component.email = 'a@b.com';
    component.username = 'newPlayer';
    component.password = 'Password123!';
    component.confirmPassword = 'Password123!';
    component.selectAvatar({ avatar: AvatarEnum.Avatar2, isTaken: false });
    supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
    supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
    await component.onEmailBlur();
    await component.onUsernameBlur();

    supabaseServiceSpy.signUpWithProfile.and.resolveTo('user-1');

    await component.submit();

    expect(supabaseServiceSpy.signUpWithProfile).toHaveBeenCalledWith('a@b.com', 'Password123!', 'newPlayer', AvatarEnum.Avatar2);
    expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith({ id: 'user-1', username: 'newPlayer', avatar: AvatarEnum.Avatar2, isOnline: true });
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('should surface the signup error and re-enable submission on failure', async () => {
    component.email = 'a@b.com';
    component.username = 'newPlayer';
    component.password = 'Password123!';
    component.confirmPassword = 'Password123!';
    component.selectAvatar({ avatar: AvatarEnum.Avatar1, isTaken: false });
    supabaseServiceSpy.checkEmailAvailable.and.resolveTo(true);
    supabaseServiceSpy.checkUsernameAvailable.and.resolveTo(true);
    await component.onEmailBlur();
    await component.onUsernameBlur();

    supabaseServiceSpy.signUpWithProfile.and.rejectWith(new Error(AuthMessages.EmailTaken));

    await component.submit();

    expect(component.errorMessage).toBe(AuthMessages.EmailTaken);
    expect(component.isSubmitting).toBeFalse();
  });
});
