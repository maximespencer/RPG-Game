import { TestBed } from '@angular/core/testing';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { Subject } from 'rxjs';
import { AuthStateService } from './auth-state.service';

const PENDING_TICKS = 3;

describe('AuthStateService', () => {
    let service: AuthStateService;
    let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
    let sessionPresenceSpy: jasmine.SpyObj<SessionPresenceService>;
    let authStateChange$: Subject<{ event: AuthChangeEvent; session: Session | null }>;

    const mockProfile: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };
    const mockSession = { user: { id: 'user-1' } } as unknown as Session;

    beforeEach(() => {
        authStateChange$ = new Subject();
        supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', [
            'onAuthStateChange',
            'getSession',
            'getProfile',
            'signOut',
            'isAccountDeleted',
            'clearLocalSession',
        ]);
        supabaseServiceSpy.isAccountDeleted.and.resolveTo(false);
        supabaseServiceSpy.clearLocalSession.and.resolveTo();
        supabaseServiceSpy.onAuthStateChange.and.returnValue(authStateChange$);
        supabaseServiceSpy.getSession.and.resolveTo(null);
        supabaseServiceSpy.getProfile.and.resolveTo(mockProfile);
        sessionPresenceSpy = jasmine.createSpyObj('SessionPresenceService', ['start']);
        sessionPresenceSpy.start.and.resolveTo();

        TestBed.configureTestingModule({
            providers: [
                AuthStateService,
                { provide: SupabaseService, useValue: supabaseServiceSpy },
                { provide: SessionPresenceService, useValue: sessionPresenceSpy },
            ],
        });

        service = TestBed.inject(AuthStateService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should start with no current user', () => {
        expect(service.currentUser$.value).toBeNull();
        expect(service.isAuthenticated()).toBeFalse();
    });

    it('should load the profile from an existing session on initialize()', async () => {
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);

        await service.initialize();

        expect(supabaseServiceSpy.getProfile).toHaveBeenCalledWith('user-1');
        expect(sessionPresenceSpy.start).toHaveBeenCalledWith(mockSession);
        expect(service.currentUser$.value).toEqual(mockProfile);
        expect(service.isAuthenticated()).toBeTrue();
    });

    it('does not restore a session the server cannot confirm', async () => {
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        sessionPresenceSpy.start.and.rejectWith(new Error('unreachable'));

        await expectAsync(service.initialize()).toBeResolved();

        expect(service.isAuthenticated()).toBeFalse();
    });

    describe('restore failure', () => {
        beforeEach(() => supabaseServiceSpy.getSession.and.resolveTo(mockSession));

        it('reports an expired session when the stored login lost its lease', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo({ ...mockProfile, isOnline: false });

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.SessionExpired);
        });

        it('reports the presence service reason when the server refuses the session', async () => {
            sessionPresenceSpy.start.and.rejectWith(new Error(AuthMessages.SessionNotConfirmed));

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.SessionNotConfirmed);
        });

        it('reports an unreachable server when the confirmation times out', async () => {
            sessionPresenceSpy.start.and.rejectWith(new Error(AuthMessages.ServerUnreachable));

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.ServerUnreachable);
        });

        it('falls back to the service being unavailable for any other error', async () => {
            sessionPresenceSpy.start.and.rejectWith(new Error('boom'));

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.ServiceUnavailable);
        });

        it('reports the service as unavailable when the profile cannot be read', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo(null);

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.ServiceUnavailable);
            expect(supabaseServiceSpy.clearLocalSession).not.toHaveBeenCalled();
        });

        it('forgets a stored login whose account was deleted from another device (#128)', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo(null);
            supabaseServiceSpy.isAccountDeleted.and.resolveTo(true);

            await service.initialize();

            expect(supabaseServiceSpy.isAccountDeleted).toHaveBeenCalledWith('user-1');
            expect(supabaseServiceSpy.clearLocalSession).toHaveBeenCalled();
            expect(service.takeRestoreFailure()).toBe(AuthMessages.AccountDeleted);
            expect(service.isAuthenticated()).toBeFalse();
        });

        it('still says the account was deleted when clearing the session fires SIGNED_OUT', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo(null);
            supabaseServiceSpy.isAccountDeleted.and.resolveTo(true);
            supabaseServiceSpy.clearLocalSession.and.callFake(async () => authStateChange$.next({ event: 'SIGNED_OUT', session: null }));

            await service.initialize();

            expect(service.takeRestoreFailure()).toBe(AuthMessages.AccountDeleted);
        });

        it('keeps reporting an outage when the deletion check itself fails', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo(null);
            supabaseServiceSpy.isAccountDeleted.and.rejectWith(new Error(AuthMessages.ServiceUnavailable));

            await service.initialize();

            expect(supabaseServiceSpy.clearLocalSession).not.toHaveBeenCalled();
            expect(service.takeRestoreFailure()).toBe(AuthMessages.ServiceUnavailable);
        });

        it('hands the failure out only once', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo({ ...mockProfile, isOnline: false });
            await service.initialize();

            service.takeRestoreFailure();

            expect(service.takeRestoreFailure()).toBeNull();
        });

        it('forgets the failure once a user logs in', async () => {
            supabaseServiceSpy.getProfile.and.resolveTo({ ...mockProfile, isOnline: false });
            await service.initialize();

            service.setCurrentUser(mockProfile);

            expect(service.takeRestoreFailure()).toBeNull();
        });

        it('reports nothing when there was no stored session', async () => {
            supabaseServiceSpy.getSession.and.resolveTo(null);

            await service.initialize();

            expect(service.takeRestoreFailure()).toBeNull();
        });

        it('reports nothing when the session was restored', async () => {
            await service.initialize();

            expect(service.takeRestoreFailure()).toBeNull();
        });
    });

    it('a delayed server confirmation cannot restore a user after logout', async () => {
        let confirm!: () => void;
        sessionPresenceSpy.start.and.returnValue(new Promise<void>((resolve) => (confirm = resolve)));
        authStateChange$.next({ event: 'TOKEN_REFRESHED', session: mockSession });
        for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();
        authStateChange$.next({ event: 'SIGNED_OUT', session: null });
        confirm();
        for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();

        expect(sessionPresenceSpy.start).toHaveBeenCalled();
        expect(service.isAuthenticated()).toBeFalse();
    });

    // F5: INITIAL_SESSION starts a second refresh while initialize()'s is still reading the profile.
    it('initialize() waits for a refresh that supersedes its own instead of resolving unauthenticated', async () => {
        const profileReads: ((profile: UserProfile) => void)[] = [];
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.callFake(async () => new Promise<UserProfile>((resolve) => profileReads.push(resolve)));

        let settled = false;
        const init = service.initialize().then(() => (settled = true));
        for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();
        authStateChange$.next({ event: 'INITIAL_SESSION', session: mockSession });
        for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();

        profileReads[0](mockProfile);
        for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();
        expect(settled).toBeFalse();

        profileReads[1](mockProfile);
        await init;
        expect(service.isAuthenticated()).toBeTrue();
    });

    it('should only fetch the session once even if initialize() is called twice', async () => {
        await service.initialize();
        await service.initialize();

        expect(supabaseServiceSpy.getSession).toHaveBeenCalledTimes(1);
    });

    it('does not publish SIGNED_IN before claim_session succeeds', async () => {
        authStateChange$.next({ event: 'SIGNED_IN', session: mockSession });
        await Promise.resolve();

        expect(service.currentUser$.value).toBeNull();
        expect(supabaseServiceSpy.getProfile).not.toHaveBeenCalled();
    });

    it('does not restore a session whose profile is offline', async () => {
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.resolveTo({ ...mockProfile, isOnline: false });
        await service.initialize();
        expect(service.isAuthenticated()).toBeFalse();
        expect(supabaseServiceSpy.getProfile).toHaveBeenCalledWith('user-1');
        expect(sessionPresenceSpy.start).not.toHaveBeenCalled();
    });

    it('does not restore a session without a profile', async () => {
        supabaseServiceSpy.getSession.and.resolveTo(mockSession);
        supabaseServiceSpy.getProfile.and.resolveTo(null);
        await service.initialize();
        expect(service.isAuthenticated()).toBeFalse();
    });

    it('a delayed profile response cannot restore a user after logout', async () => {
        let resolveProfile!: (profile: UserProfile) => void;
        supabaseServiceSpy.getProfile.and.returnValue(new Promise((resolve) => (resolveProfile = resolve)));
        authStateChange$.next({ event: 'TOKEN_REFRESHED', session: mockSession });
        await Promise.resolve();
        authStateChange$.next({ event: 'SIGNED_OUT', session: null });
        resolveProfile(mockProfile);
        await Promise.resolve();
        expect(service.isAuthenticated()).toBeFalse();
    });

    it('should clear the current user when the auth state changes to no session', async () => {
        service.setCurrentUser(mockProfile);

        authStateChange$.next({ event: 'SIGNED_OUT', session: null });
        await Promise.resolve();

        expect(service.currentUser$.value).toBeNull();
    });

    it('should resolve to "not authenticated" instead of rejecting when the server is unreachable', async () => {
        supabaseServiceSpy.getSession.and.rejectWith(new Error('supabaseUrl is required.'));

        await expectAsync(service.initialize()).toBeResolved();

        expect(service.isAuthenticated()).toBeFalse();
    });

    describe('logOut', () => {
        it('should sign out and clear the current user', async () => {
            supabaseServiceSpy.signOut.and.resolveTo();
            service.setCurrentUser(mockProfile);

            await service.logOut();

            expect(supabaseServiceSpy.signOut).toHaveBeenCalledTimes(1);
            expect(service.currentUser$.value).toBeNull();
        });

        // Regression: a double click on "Se déconnecter" started a second signOut() that SupabaseService
        // refused, surfacing as an uncaught "service indisponible" error.
        it('should share one sign-out between calls made while it is in progress', async () => {
            let finish!: () => void;
            supabaseServiceSpy.signOut.and.returnValue(new Promise<void>((resolve) => (finish = resolve)));

            const first = service.logOut();
            const second = service.logOut();
            finish();
            await Promise.all([first, second]);

            expect(second).toBe(first);
            expect(supabaseServiceSpy.signOut).toHaveBeenCalledTimes(1);
        });

        it('should allow a new logout once the previous one failed', async () => {
            supabaseServiceSpy.signOut.and.rejectWith(new Error('down'));
            await expectAsync(service.logOut()).toBeRejected();

            supabaseServiceSpy.signOut.and.resolveTo();
            await service.logOut();
            expect(supabaseServiceSpy.signOut).toHaveBeenCalledTimes(2);
        });
    });
});
