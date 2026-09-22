import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { Subject } from 'rxjs';
import { AuthStateService } from './auth-state.service';

describe('AuthStateService', () => {
  let service: AuthStateService;
  let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
  let authStateChange$: Subject<{ event: AuthChangeEvent; session: Session | null }>;

  const mockProfile: UserProfile = { id: 'user-1', username: 'Player', avatar: AvatarEnum.Avatar1, isOnline: true };
  const mockSession = { user: { id: 'user-1' } } as unknown as Session;

  beforeEach(() => {
    authStateChange$ = new Subject();
    supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['onAuthStateChange', 'getSession', 'getProfile']);
    supabaseServiceSpy.onAuthStateChange.and.returnValue(authStateChange$);
    supabaseServiceSpy.getSession.and.resolveTo(null);
    supabaseServiceSpy.getProfile.and.resolveTo(mockProfile);

    TestBed.configureTestingModule({
      providers: [AuthStateService, { provide: SupabaseService, useValue: supabaseServiceSpy }],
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
    expect(service.currentUser$.value).toEqual(mockProfile);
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
});
