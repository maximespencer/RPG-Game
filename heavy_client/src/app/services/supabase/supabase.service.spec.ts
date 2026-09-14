import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { environment } from 'src/environments/environment';
import { SupabaseService } from './supabase.service';

// eslint-disable-next-line @typescript-eslint/naming-convention -- field name comes from Supabase's Session type
const mockSessionWithToken = { access_token: 'token-1' };

describe('SupabaseService', () => {
  let service: SupabaseService;
  let httpMock: HttpTestingController;
  let authSpy: jasmine.SpyObj<{
    signUp: jasmine.Spy;
    signInWithPassword: jasmine.Spy;
    signOut: jasmine.Spy;
    updateUser: jasmine.Spy;
    getSession: jasmine.Spy;
    onAuthStateChange: jasmine.Spy;
  }>;
  let rpcSpy: jasmine.Spy;
  let mockClient: {
    auth: typeof authSpy;
    rpc: jasmine.Spy;
    from: jasmine.Spy;
  };

  beforeEach(() => {
    authSpy = jasmine.createSpyObj('auth', ['signUp', 'signInWithPassword', 'signOut', 'updateUser', 'getSession', 'onAuthStateChange']);
    rpcSpy = jasmine.createSpy('rpc');
    mockClient = { auth: authSpy, rpc: rpcSpy, from: jasmine.createSpy('from') };

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [SupabaseService],
    });

    service = TestBed.inject(SupabaseService);
    httpMock = TestBed.inject(HttpTestingController);

    // Pre-fill the lazy `client` getter so the real createClient() is never called.
    service['supabaseClient'] = mockClient as never;
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should map a misconfigured Supabase URL to ServiceUnavailable instead of the SDK internal message', async () => {
    service['supabaseClient'] = undefined;
    const originalUrl = environment.supabaseUrl;
    environment.supabaseUrl = '';

    try {
      await expectAsync(service.getSession()).toBeRejectedWithError(AuthMessages.ServiceUnavailable);
    } finally {
      environment.supabaseUrl = originalUrl;
    }
  });

  describe('signUpWithProfile', () => {
    it('should create the profile and return the new user id on success', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
      const insertSpy = jasmine.createSpy('insert').and.resolveTo({ error: null });
      mockClient.from.and.returnValue({ insert: insertSpy });

      const id = await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1);

      expect(id).toBe('user-1');
      expect(authSpy.signUp).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password123' });
      // eslint-disable-next-line @typescript-eslint/naming-convention -- is_online is the Supabase column name
      expect(insertSpy).toHaveBeenCalledWith({ id: 'user-1', username: 'newPlayer', avatar: AvatarEnum.Avatar1, is_online: false });
    });

    it('should sign back out when signUp() implicitly created a session, so the account starts logged out', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
      mockClient.from.and.returnValue({ insert: jasmine.createSpy('insert').and.resolveTo({ error: null }) });

      await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1);

      expect(authSpy.signOut).toHaveBeenCalled();
    });

    it('should not attempt to sign out when signUp() did not return a session', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: null }, error: null });
      mockClient.from.and.returnValue({ insert: jasmine.createSpy('insert').and.resolveTo({ error: null }) });

      await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1);

      expect(authSpy.signOut).not.toHaveBeenCalled();
    });

    it('should map an "already registered" error to EmailTaken without touching profiles', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: null }, error: { message: 'User already registered' } });

      await expectAsync(service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1)).toBeRejectedWithError(
        AuthMessages.EmailTaken,
      );
      expect(mockClient.from).not.toHaveBeenCalled();
    });

    it('should map any other signUp error to the generic signup error', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: null }, error: { message: 'network issue' } });

      await expectAsync(service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1)).toBeRejectedWithError(
        AuthMessages.SignupGenericError,
      );
    });

    it('should roll back the orphaned auth user when profile creation fails and a session exists', fakeAsync(() => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
      mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });

      let rejection: Error | undefined;
      service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1).catch((err) => (rejection = err));
      tick();

      const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account'));
      expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
      req.flush(null);
      tick();

      expect(rejection?.message).toBe(AuthMessages.SignupGenericError);
    }));

    it('should not attempt a rollback when profile creation fails without a session (email confirmation still pending)', async () => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: null }, error: null });
      mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });

      await expectAsync(service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1)).toBeRejectedWithError(
        AuthMessages.SignupGenericError,
      );
      httpMock.expectNone((r) => r.url.endsWith('/api/auth/delete-account'));
    });

    it('should still surface the original profile-creation error even if the rollback request itself fails', fakeAsync(() => {
      authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
      mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });

      let rejection: Error | undefined;
      service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', AvatarEnum.Avatar1).catch((err) => (rejection = err));
      tick();

      const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account'));
      req.flush('error', { status: 500, statusText: 'Server Error' });
      tick();

      expect(rejection?.message).toBe(AuthMessages.SignupGenericError);
    }));
  });

  describe('signInWithPassword', () => {
    it('should resolve the identifier to an email, sign in, then claim the session', async () => {
      rpcSpy.and.callFake((fn: string) => {
        if (fn === 'resolve_login_email') return Promise.resolve({ data: 'a@b.com', error: null });
        if (fn === 'claim_session') return Promise.resolve({ data: 'session-id', error: null });
        return Promise.resolve({ data: null, error: null });
      });
      authSpy.signInWithPassword.and.resolveTo({ error: null });

      await service.signInWithPassword('myUsername', 'password123');

      expect(authSpy.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password123' });
      expect(rpcSpy).toHaveBeenCalledWith('claim_session');
    });

    it('should throw a generic invalid-credentials error when signInWithPassword fails', async () => {
      rpcSpy.and.resolveTo({ data: 'a@b.com', error: null });
      authSpy.signInWithPassword.and.resolveTo({ error: { message: 'Invalid login credentials' } });

      await expectAsync(service.signInWithPassword('a@b.com', 'wrong')).toBeRejectedWithError(AuthMessages.InvalidCredentials);
    });

    it('should sign back out and surface AlreadyConnectedElsewhere when claim_session rejects', async () => {
      rpcSpy.and.callFake((fn: string) => {
        if (fn === 'resolve_login_email') return Promise.resolve({ data: 'a@b.com', error: null });
        if (fn === 'claim_session') return Promise.resolve({ data: null, error: { message: 'ACCOUNT_ALREADY_ONLINE' } });
        return Promise.resolve({ data: null, error: null });
      });
      authSpy.signInWithPassword.and.resolveTo({ error: null });
      authSpy.signOut.and.resolveTo({ error: null });

      await expectAsync(service.signInWithPassword('a@b.com', 'password123')).toBeRejectedWithError(AuthMessages.AlreadyConnectedElsewhere);

      expect(rpcSpy).toHaveBeenCalledWith('release_session');
      expect(authSpy.signOut).toHaveBeenCalled();
    });
  });

  describe('checkUsernameAvailable / checkEmailAvailable', () => {
    it('should return true when the RPC reports available', async () => {
      rpcSpy.and.resolveTo({ data: true, error: null });
      expect(await service.checkUsernameAvailable('newName')).toBeTrue();
    });

    it('should return false when the RPC reports taken', async () => {
      rpcSpy.and.resolveTo({ data: false, error: null });
      expect(await service.checkUsernameAvailable('takenName')).toBeFalse();
    });

    it('should return false when the RPC errors out', async () => {
      rpcSpy.and.resolveTo({ data: null, error: { message: 'boom' } });
      expect(await service.checkEmailAvailable('a@b.com')).toBeFalse();
    });
  });

  describe('softDeleteOwnProfile', () => {
    it('should resolve when the RPC succeeds', async () => {
      rpcSpy.and.resolveTo({ error: null });
      await expectAsync(service.softDeleteOwnProfile()).toBeResolved();
    });

    it('should throw DeleteGenericError when the RPC fails', async () => {
      rpcSpy.and.resolveTo({ error: { message: 'boom' } });
      await expectAsync(service.softDeleteOwnProfile()).toBeRejectedWithError(AuthMessages.DeleteGenericError);
    });
  });

  describe('finalizeAccountDeletion', () => {
    it('should DELETE the finalize endpoint with a bearer token', (done) => {
      service.finalizeAccountDeletion('token-123').subscribe(() => {
        done();
      });

      const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account'));
      expect(req.request.method).toBe('DELETE');
      expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
      req.flush(null);
    });

    it('should map a failed request to DeleteGenericError', (done) => {
      service.finalizeAccountDeletion('token-123').subscribe({
        error: (err: Error) => {
          expect(err.message).toBe(AuthMessages.DeleteGenericError);
          done();
        },
      });

      const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account'));
      req.flush('error', { status: 500, statusText: 'Server Error' });
    });
  });
});
