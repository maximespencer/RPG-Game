import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { Session } from '@supabase/supabase-js';
import { LoginPageComponent } from './login-page.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('LoginPageComponent', () => {
    let component: LoginPageComponent;
    let fixture: ComponentFixture<LoginPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
    let authStateSpy: jasmine.SpyObj<AuthStateService>;
    let sessionPresenceSpy: jasmine.SpyObj<SessionPresenceService>;

    const mockProfile: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };
    const mockSession = { user: { id: 'user-1' } } as unknown as Session;

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
        routerSpy.getCurrentNavigation.and.returnValue(null);
        supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['signInWithPassword', 'getSession', 'getProfile', 'signOut']);
        supabaseServiceSpy.signOut.and.resolveTo();
        authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser']);
        sessionPresenceSpy = jasmine.createSpyObj('SessionPresenceService', ['start']);
        sessionPresenceSpy.start.and.resolveTo();

        await TestBed.configureTestingModule({
            imports: [LoginPageComponent],
            providers: [
                provideTranslateService(),
                { provide: Router, useValue: routerSpy },
                { provide: SupabaseService, useValue: supabaseServiceSpy },
                { provide: AuthStateService, useValue: authStateSpy },
                { provide: SessionPresenceService, useValue: sessionPresenceSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(LoginPageComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('shows the message passed by the page that navigated here', () => {
        const navigation = { extras: { state: { toast: 'passwordReset.success' } } };
        routerSpy.getCurrentNavigation.and.returnValue(navigation as unknown as ReturnType<Router['getCurrentNavigation']>);

        const page = TestBed.createComponent(LoginPageComponent).componentInstance;

        expect(page.toastMessage).toBe('passwordReset.success');
        expect(component.toastMessage).toBeNull();
    });

    it('opens the forgot-password page', () => {
        component.goToForgotPassword();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/forgot-password']);
    });

    it('should disable submit until both fields are filled', () => {
        expect(component.isSubmitDisabled).toBeTrue();
        component.identifier = 'someone';
        expect(component.isSubmitDisabled).toBeTrue();
        component.password = 'password123';
        expect(component.isSubmitDisabled).toBeFalse();
    });

    it('should sign in, load the profile and navigate home on success', async () => {
        component.identifier = 'someone';
        component.password = 'password123';
        supabaseServiceSpy.signInWithPassword.and.resolveTo();
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.resolveTo(mockProfile);

        await component.submit();

        expect(supabaseServiceSpy.signInWithPassword).toHaveBeenCalledWith('someone', 'password123');
        expect(sessionPresenceSpy.start).toHaveBeenCalledWith(mockSession);
        expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(mockProfile);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/home']);
        expect(component.isLoading).toBeFalse();
    });

    it('should show the generic invalid-credentials message on failure', async () => {
        component.identifier = 'someone';
        component.password = 'wrong';
        supabaseServiceSpy.signInWithPassword.and.rejectWith(new Error(AuthMessages.InvalidCredentials));

        await component.submit();

        expect(component.errorMessage).toBe(AuthMessages.InvalidCredentials);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
        expect(component.isLoading).toBeFalse();
    });

    it('should show the already-connected-elsewhere message when the session is already claimed', async () => {
        component.identifier = 'someone';
        component.password = 'password123';
        supabaseServiceSpy.signInWithPassword.and.rejectWith(new Error(AuthMessages.AlreadyConnectedElsewhere));

        await component.submit();

        expect(component.errorMessage).toBe(AuthMessages.AlreadyConnectedElsewhere);
    });

    it('should not submit twice while a request is already in flight', async () => {
        component.identifier = 'someone';
        component.password = 'password123';
        component.isLoading = true;

        await component.submit();

        expect(supabaseServiceSpy.signInWithPassword).not.toHaveBeenCalled();
    });

    it('cleans up a successful claim when the profile is missing, without navigating home', async () => {
        component.identifier = 'testName';
        component.password = 'password';
        supabaseServiceSpy.signInWithPassword.and.resolveTo();
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.resolveTo(null);
        await component.submit();
        expect(supabaseServiceSpy.signOut).toHaveBeenCalled();
        expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('refuses the login and releases the claim when the server cannot confirm the session', async () => {
        component.identifier = 'someone';
        component.password = 'password123';
        supabaseServiceSpy.signInWithPassword.and.resolveTo();
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.resolveTo(mockProfile);
        sessionPresenceSpy.start.and.rejectWith(new Error(AuthMessages.ServerUnreachable));

        await component.submit();

        expect(component.errorMessage).toBe(AuthMessages.ServerUnreachable);
        expect(supabaseServiceSpy.signOut).toHaveBeenCalled();
        expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    // Regression: a pasted identifier with stray spaces was reported as a wrong password.
    it('should sign in with the identifier trimmed and the password as typed', async () => {
        component.identifier = '  someone ';
        component.password = ' pass word ';
        supabaseServiceSpy.signInWithPassword.and.rejectWith(new Error('nope'));

        await component.submit();

        expect(supabaseServiceSpy.signInWithPassword).toHaveBeenCalledWith('someone', ' pass word ');
    });

    it('should keep submit disabled for a whitespace-only identifier', () => {
        component.identifier = '   ';
        component.password = 'password123';
        expect(component.isSubmitDisabled).toBeTrue();
    });
});
