import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { environment } from 'src/environments/environment';
import { SupabaseService } from './supabase.service';

// eslint-disable-next-line @typescript-eslint/naming-convention -- field name comes from Supabase's Session type
const mockSessionWithToken = { access_token: 'token-1', user: { id: 'user-1' } };

describe('SupabaseService', () => {
    let service: SupabaseService;
    let httpMock: HttpTestingController;
    let authSpy: jasmine.SpyObj<{
        signUp: jasmine.Spy;
        signInWithPassword: jasmine.Spy;
        signOut: jasmine.Spy;
        updateUser: jasmine.Spy;
        getSession: jasmine.Spy;
        getUser: jasmine.Spy;
        onAuthStateChange: jasmine.Spy;
    }>;
    let rpcSpy: jasmine.Spy;
    let storageUploadSpy: jasmine.Spy;
    let storageRemoveSpy: jasmine.Spy;
    let storageGetPublicUrlSpy: jasmine.Spy;
    let mockClient: {
        auth: typeof authSpy;
        rpc: jasmine.Spy;
        from: jasmine.Spy;
        storage: { from: jasmine.Spy };
    };

    beforeEach(() => {
        authSpy = jasmine.createSpyObj('auth', [
            'signUp',
            'signInWithPassword',
            'signOut',
            'updateUser',
            'getSession',
            'getUser',
            'onAuthStateChange',
        ]);
        authSpy.getSession.and.resolveTo({ data: { session: null }, error: null });
        authSpy.getUser.and.resolveTo({ data: { user: { email: 'player@example.test' } }, error: null });
        authSpy.signOut.and.resolveTo({ error: null });
        rpcSpy = jasmine.createSpy('rpc');
        storageUploadSpy = jasmine.createSpy('upload').and.resolveTo({ error: null });
        storageRemoveSpy = jasmine.createSpy('remove').and.resolveTo({ error: null });
        storageGetPublicUrlSpy = jasmine
            .createSpy('getPublicUrl')
            .and.callFake((path: string) => ({ data: { publicUrl: `https://storage.example.test/avatars/${path}` } }));
        mockClient = {
            auth: authSpy,
            rpc: rpcSpy,
            from: jasmine.createSpy('from'),
            storage: {
                from: jasmine.createSpy('storage.from').and.returnValue({
                    upload: storageUploadSpy,
                    remove: storageRemoveSpy,
                    getPublicUrl: storageGetPublicUrlSpy,
                }),
            },
        };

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

    describe('isAccountDeleted', () => {
        const queryResolving = (result: { data: unknown; error: unknown }) => {
            const maybeSingle = jasmine.createSpy('maybeSingle').and.resolveTo(result);
            const eq = jasmine.createSpy('eq').and.returnValue({ maybeSingle });
            const select = jasmine.createSpy('select').and.returnValue({ eq });
            mockClient.from.and.returnValue({ select });
            return eq;
        };

        it('says an account is deleted when its profile row is gone', async () => {
            const eq = queryResolving({ data: null, error: null });

            await expectAsync(service.isAccountDeleted('user-1')).toBeResolvedTo(true);
            expect(mockClient.from).toHaveBeenCalledWith('profiles');
            expect(eq).toHaveBeenCalledWith('id', 'user-1');
        });

        it('says an account still exists when its profile row is there', async () => {
            queryResolving({ data: { id: 'user-1' }, error: null });

            await expectAsync(service.isAccountDeleted('user-1')).toBeResolvedTo(false);
        });

        it('never takes an outage for a deletion', async () => {
            queryResolving({ data: null, error: { message: 'offline' } });

            await expectAsync(service.isAccountDeleted('user-1')).toBeRejectedWithError(AuthMessages.ServiceUnavailable);
        });
    });

    describe('getProfile', () => {
        it('reads is_online by name from profiles, where it is computed from the session lease', async () => {
            const row = {
                id: 'user-1',
                username: 'Player',
                avatar: ProfileAvatarEnum.Profile1,
                // eslint-disable-next-line @typescript-eslint/naming-convention -- is_online is the Supabase column name
                is_online: true,
                // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Supabase column name
                custom_avatar_path: null,
                theme: ThemeEnum.Dark,
            };
            const single = jasmine.createSpy('single').and.resolveTo({ data: row, error: null });
            const eq = jasmine.createSpy('eq').and.returnValue({ single });
            const select = jasmine.createSpy('select').and.returnValue({ eq });
            mockClient.from.and.returnValue({ select });

            const profile = await service.getProfile('user-1');

            expect(mockClient.from).toHaveBeenCalledWith('profiles');
            expect(select).toHaveBeenCalledWith('id, username, avatar, is_online, custom_avatar_path, theme, language, name_color');
            expect(eq).toHaveBeenCalledWith('id', 'user-1');
            expect(profile).toEqual({
                id: 'user-1',
                username: 'Player',
                avatar: ProfileAvatarEnum.Profile1,
                isOnline: true,
                theme: ThemeEnum.Dark,
                language: LanguageEnum.French,
                customAvatarPath: null,
                nameColor: null,
                email: 'player@example.test',
            });
        });

        it('merges in the email from the Auth user, since it has no profiles column', async () => {
            // eslint-disable-next-line @typescript-eslint/naming-convention -- is_online is the Supabase column name
            const row = { id: 'user-1', username: 'Player', avatar: ProfileAvatarEnum.Profile1, is_online: true };
            const single = jasmine.createSpy('single').and.resolveTo({ data: row, error: null });
            mockClient.from.and.returnValue({ select: () => ({ eq: () => ({ single }) }) });
            authSpy.getUser.and.resolveTo({ data: { user: { email: 'someone@example.test' } }, error: null });

            const profile = await service.getProfile('user-1');

            expect(profile?.email).toBe('someone@example.test');
        });

        it('carries a custom avatar path when one is stored', async () => {
            const avatar = ProfileAvatarEnum.Profile1;
            // eslint-disable-next-line @typescript-eslint/naming-convention -- is_online/custom_avatar_path are Supabase column names
            const row = { id: 'user-1', username: 'Player', avatar, is_online: true, custom_avatar_path: 'user-1/avatar.jpg' };
            const single = jasmine.createSpy('single').and.resolveTo({ data: row, error: null });
            mockClient.from.and.returnValue({ select: () => ({ eq: () => ({ single }) }) });

            const profile = await service.getProfile('user-1');

            expect(profile?.customAvatarPath).toBe('user-1/avatar.jpg');
        });

        it('returns null when the profile cannot be read', async () => {
            const single = jasmine.createSpy('single').and.resolveTo({ data: null, error: { message: 'boom' } });
            mockClient.from.and.returnValue({ select: () => ({ eq: () => ({ single }) }) });

            expect(await service.getProfile('user-1')).toBeNull();
        });
    });

    describe('signUpWithProfile', () => {
        it('should create the profile and return the new user id on success', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            const insertSpy = jasmine.createSpy('insert').and.resolveTo({ error: null });
            mockClient.from.and.returnValue({ insert: insertSpy });

            const id = await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', {
                kind: 'predefined',
                avatar: ProfileAvatarEnum.Profile1,
            });

            expect(id).toBe('user-1');
            expect(authSpy.signUp).toHaveBeenCalledWith({ email: 'a@b.com', password: 'password123' });
            expect(insertSpy).toHaveBeenCalledWith({ id: 'user-1', username: 'newPlayer', avatar: ProfileAvatarEnum.Profile1 });
        });

        it('should sign back out when signUp() implicitly created a session, so the account starts logged out', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            mockClient.from.and.returnValue({ insert: jasmine.createSpy('insert').and.resolveTo({ error: null }) });

            await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 });

            expect(authSpy.signOut).toHaveBeenCalled();
        });

        it('should not attempt to sign out when signUp() did not return a session', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: null }, error: null });
            mockClient.from.and.returnValue({ insert: jasmine.createSpy('insert').and.resolveTo({ error: null }) });

            await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 });

            expect(authSpy.signOut).not.toHaveBeenCalled();
        });

        it('should map an "already registered" error to EmailTaken without touching profiles', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: null }, error: { message: 'User already registered' } });

            await expectAsync(
                service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 }),
            ).toBeRejectedWithError(AuthMessages.EmailTaken);
            expect(mockClient.from).not.toHaveBeenCalled();
        });

        it('should map any other signUp error to the generic signup error', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: null }, error: { message: 'network issue' } });

            await expectAsync(
                service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 }),
            ).toBeRejectedWithError(AuthMessages.SignupGenericError);
        });

        it('should roll back the orphaned auth user when profile creation fails and a session exists', fakeAsync(() => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });

            let rejection: Error | undefined;
            service
                .signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 })
                .catch((err) => (rejection = err));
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

            await expectAsync(
                service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 }),
            ).toBeRejectedWithError(AuthMessages.SignupGenericError);
            httpMock.expectNone((r) => r.url.endsWith('/api/auth/delete-account'));
        });

        it('should still surface the original profile-creation error even if the rollback request itself fails', fakeAsync(() => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });

            let rejection: Error | undefined;
            service
                .signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile1 })
                .catch((err) => (rejection = err));
            tick();

            const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account'));
            req.flush('error', { status: 500, statusText: 'Server Error' });
            tick();

            expect(rejection?.message).toBe(AuthMessages.SignupGenericError);
        }));

        it('should upload an uploaded avatar and persist its storage path', async () => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: null }, error: null });
            const insertSpy = jasmine.createSpy('insert').and.resolveTo({ error: null });
            mockClient.from.and.returnValue({ insert: insertSpy });
            const file = new File(['data'], 'photo.png', { type: 'image/png' });

            const id = await service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'uploaded', file });

            expect(id).toBe('user-1');
            expect(mockClient.storage.from).toHaveBeenCalledWith('avatars');
            expect(storageUploadSpy).toHaveBeenCalledWith(jasmine.stringMatching(/^user-1\/avatar-[\w-]+\.png$/), file, {
                contentType: 'image/png',
                upsert: true,
            });
            expect(insertSpy).toHaveBeenCalledWith(
                jasmine.objectContaining({
                    id: 'user-1',
                    username: 'newPlayer',
                    avatar: ProfileAvatarEnum.Profile1,
                    // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Postgres column name
                    custom_avatar_path: jasmine.stringMatching(/^user-1\/avatar-[\w-]+\.png$/),
                }),
            );
        });

        it('should roll back the upload and the auth user when the upload itself fails', fakeAsync(() => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            storageUploadSpy.and.resolveTo({ error: { message: 'too large' } });
            const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });

            let rejection: Error | undefined;
            service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'uploaded', file }).catch((err) => (rejection = err));
            tick();

            httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account')).flush(null);
            tick();

            expect(rejection?.message).toBe(AuthMessages.AvatarUploadError);
            expect(mockClient.from).not.toHaveBeenCalled();
            expect(storageRemoveSpy).not.toHaveBeenCalled();
        }));

        it('should remove the uploaded photo when profile creation fails afterwards', fakeAsync(() => {
            authSpy.signUp.and.resolveTo({ data: { user: { id: 'user-1' }, session: mockSessionWithToken }, error: null });
            mockClient.from.and.returnValue({ insert: () => Promise.resolve({ error: { message: 'boom' } }) });
            const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });

            service.signUpWithProfile('a@b.com', 'password123', 'newPlayer', { kind: 'uploaded', file }).catch(() => undefined);
            tick();

            httpMock.expectOne((r) => r.url.endsWith('/api/auth/delete-account')).flush(null);
            tick();

            expect(storageRemoveSpy).toHaveBeenCalledWith([jasmine.stringMatching(/^user-1\/avatar-[\w-]+\.jpg$/)]);
        }));
    });

    describe('updateAvatar', () => {
        it('should switch to a predefined avatar and clear the custom path', async () => {
            const eq = jasmine.createSpy('eq').and.resolveTo({ error: null });
            const update = jasmine.createSpy('update').and.returnValue({ eq });
            mockClient.from.and.returnValue({ update });

            const changes = await service.updateAvatar('user-1', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile3 }, 'user-1/avatar.jpg');

            // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Postgres column name
            expect(update).toHaveBeenCalledWith({ avatar: ProfileAvatarEnum.Profile3, custom_avatar_path: null });
            expect(storageRemoveSpy).toHaveBeenCalledWith(['user-1/avatar.jpg']);
            expect(changes).toEqual({ avatar: ProfileAvatarEnum.Profile3, customAvatarPath: null });
        });

        it('should not attempt a removal when there was no previous custom photo', async () => {
            const eq = jasmine.createSpy('eq').and.resolveTo({ error: null });
            mockClient.from.and.returnValue({ update: jasmine.createSpy('update').and.returnValue({ eq }) });

            await service.updateAvatar('user-1', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile3 }, null);

            expect(storageRemoveSpy).not.toHaveBeenCalled();
        });

        it('should throw ProfileUpdateError when clearing the custom path fails', async () => {
            const eq = jasmine.createSpy('eq').and.resolveTo({ error: { message: 'boom' } });
            mockClient.from.and.returnValue({ update: jasmine.createSpy('update').and.returnValue({ eq }) });

            await expectAsync(service.updateAvatar('user-1', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile3 })).toBeRejectedWithError(
                AuthMessages.ProfileUpdateError,
            );
            expect(storageRemoveSpy).not.toHaveBeenCalled();
        });

        it('should upload a new photo, persist it, then remove the previous one', async () => {
            const eq = jasmine.createSpy('eq').and.resolveTo({ error: null });
            mockClient.from.and.returnValue({ update: jasmine.createSpy('update').and.returnValue({ eq }) });
            const file = new File(['data'], 'photo.webp', { type: 'image/webp' });

            const changes = await service.updateAvatar('user-1', { kind: 'uploaded', file }, 'user-1/avatar.jpg');

            expect(storageUploadSpy).toHaveBeenCalledWith(jasmine.stringMatching(/^user-1\/avatar-[\w-]+\.webp$/), file, {
                contentType: 'image/webp',
                upsert: true,
            });
            // The previous photo is always a different key now (each upload gets a unique one), so a
            // replace must always clean it up - this is what actually fixes stale browser image caching.
            expect(storageRemoveSpy).toHaveBeenCalledWith(['user-1/avatar.jpg']);
            expect(changes.customAvatarPath).toMatch(/^user-1\/avatar-[\w-]+\.webp$/);
        });

        it('should clean up the upload when persisting the new path fails', async () => {
            const eq = jasmine.createSpy('eq').and.resolveTo({ error: { message: 'boom' } });
            mockClient.from.and.returnValue({ update: jasmine.createSpy('update').and.returnValue({ eq }) });
            const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });

            await expectAsync(service.updateAvatar('user-1', { kind: 'uploaded', file })).toBeRejectedWithError(AuthMessages.ProfileUpdateError);

            expect(storageRemoveSpy).toHaveBeenCalledWith([jasmine.stringMatching(/^user-1\/avatar-[\w-]+\.jpg$/)]);
        });
    });

    describe('getAvatarPublicUrl', () => {
        it('should resolve the public Storage URL for a path', () => {
            expect(service.getAvatarPublicUrl('user-1/avatar.jpg')).toBe('https://storage.example.test/avatars/user-1/avatar.jpg');
            expect(mockClient.storage.from).toHaveBeenCalledWith('avatars');
        });
    });

    describe('signInWithPassword', () => {
        it('should resolve the identifier to an email, sign in, then claim the session', async () => {
            rpcSpy.and.callFake((fn: string) => {
                if (fn === 'resolve_login_email') return Promise.resolve({ data: 'a@b.com', error: null });
                if (fn === 'claim_session') return Promise.resolve({ data: null, error: null });
                throw new Error(`Unexpected RPC: ${fn}`);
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

            expect(rpcSpy).not.toHaveBeenCalledWith('release_session');
            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
        });

        it('preserves an existing online local session and refuses the login', async () => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken } });
            spyOn(service, 'getProfile').and.resolveTo({
                id: 'user-1',
                username: 'testName',
                avatar: ProfileAvatarEnum.Profile1,
                isOnline: true,
                theme: ThemeEnum.Dark,
                language: LanguageEnum.French,
            });

            await expectAsync(service.signInWithPassword('testName', 'password')).toBeRejectedWithError(AuthMessages.AlreadyConnectedElsewhere);

            // The stored JWT is what release_session() is fenced on, so a refused login must leave the
            // session untouched.
            expect(rpcSpy).not.toHaveBeenCalled();
            expect(authSpy.signInWithPassword).not.toHaveBeenCalled();
            expect(authSpy.signOut).not.toHaveBeenCalled();
        });

        it('can log in again when a stored JWT remains but the profile is offline', async () => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken } });
            spyOn(service, 'getProfile').and.resolveTo({
                id: 'user-1',
                username: 'testName',
                avatar: ProfileAvatarEnum.Profile1,
                isOnline: false,
                theme: ThemeEnum.Dark,
                language: LanguageEnum.French,
            });
            rpcSpy.and.callFake((name: string) => {
                if (name === 'resolve_login_email') return Promise.resolve({ data: 'test@example.test', error: null });
                if (name === 'claim_session') return Promise.resolve({ data: null, error: null });
                throw new Error(`Unexpected RPC: ${name}`);
            });
            authSpy.signInWithPassword.and.resolveTo({ error: null });
            await service.signInWithPassword('testName', 'password');
            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
            expect(authSpy.signInWithPassword).toHaveBeenCalledWith({ email: 'test@example.test', password: 'password' });
            expect(rpcSpy).not.toHaveBeenCalledWith('release_session');
        });

        it('preserves a stored session when the profile cannot be read', async () => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken } });
            spyOn(service, 'getProfile').and.resolveTo(null);
            // The server could not even say whether the account still exists.
            spyOn(service, 'isAccountDeleted').and.rejectWith(new Error(AuthMessages.ServiceUnavailable));
            await expectAsync(service.signInWithPassword('testName', 'password')).toBeRejectedWithError(AuthMessages.ServiceUnavailable);
            expect(authSpy.signOut).not.toHaveBeenCalled();
            expect(authSpy.signInWithPassword).not.toHaveBeenCalled();
            expect(rpcSpy).not.toHaveBeenCalled();
        });

        it('clears a stored login whose account was deleted from another device, then logs in (#128)', async () => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken } });
            spyOn(service, 'getProfile').and.resolveTo(null);
            spyOn(service, 'isAccountDeleted').and.resolveTo(true);
            rpcSpy.and.callFake((name: string) => {
                if (name === 'resolve_login_email') return Promise.resolve({ data: 'other@example.test', error: null });
                if (name === 'claim_session') return Promise.resolve({ data: null, error: null });
                throw new Error(`Unexpected RPC: ${name}`);
            });
            authSpy.signInWithPassword.and.resolveTo({ error: null });

            await service.signInWithPassword('otherName', 'password');

            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
            expect(authSpy.signInWithPassword).toHaveBeenCalledWith({ email: 'other@example.test', password: 'password' });
            expect(rpcSpy).not.toHaveBeenCalledWith('release_session');
        });

        it('does not report a database outage as an occupied account', async () => {
            rpcSpy.and.callFake((name: string) =>
                Promise.resolve({ data: 'test@example.test', error: name === 'claim_session' ? { message: 'offline' } : null }),
            );
            authSpy.signInWithPassword.and.resolveTo({ error: null });
            await expectAsync(service.signInWithPassword('testName', 'password')).toBeRejectedWithError(AuthMessages.ServiceUnavailable);
            expect(rpcSpy).not.toHaveBeenCalledWith('release_session');
            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
        });

        it('rejects overlapping login/logout until the login operation completes', async () => {
            let resolveClaim!: (value: { error: null }) => void;
            const pendingClaim = new Promise<{ error: null }>((resolve) => (resolveClaim = resolve));
            rpcSpy.and.callFake((name: string) =>
                name === 'claim_session' ? pendingClaim : Promise.resolve({ data: 'test@example.test', error: null }),
            );
            authSpy.signInWithPassword.and.resolveTo({ error: null });
            const first = service.signInWithPassword('testName', 'password');
            await expectAsync(service.signInWithPassword('testName', 'password')).toBeRejected();
            await expectAsync(service.signOut()).toBeRejected();
            resolveClaim({ error: null });
            await first;
            expect(authSpy.signInWithPassword).toHaveBeenCalledTimes(1);
        });
    });

    describe('signOut', () => {
        beforeEach(() => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken } });
        });

        it('does nothing when there is no local session', async () => {
            authSpy.getSession.and.resolveTo({ data: { session: null } });
            await service.signOut();
            expect(rpcSpy).not.toHaveBeenCalled();
            expect(authSpy.signOut).not.toHaveBeenCalled();
        });

        it('blocks a new login and a duplicate logout while release is pending', async () => {
            let resolveRelease!: (value: { error: null }) => void;
            rpcSpy.and.returnValue(new Promise((resolve) => (resolveRelease = resolve)));
            const pending = service.signOut();
            await expectAsync(service.signInWithPassword('testName', 'password')).toBeRejected();
            await expectAsync(service.signOut()).toBeRejected();
            resolveRelease({ error: null });
            await pending;
            expect(authSpy.signInWithPassword).not.toHaveBeenCalled();
            expect(authSpy.signOut).toHaveBeenCalledTimes(1);
        });

        it('releases before locally signing out, keeping the JWT available for the RPC', async () => {
            const calls: string[] = [];
            rpcSpy.and.callFake(async () => {
                calls.push('release');
                return { error: null };
            });
            authSpy.signOut.and.callFake(async () => {
                calls.push('signout');
                return { error: null };
            });
            await service.signOut();
            expect(calls).toEqual(['release', 'signout']);
            expect(rpcSpy).toHaveBeenCalledWith('release_session');
            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
        });

        it('still signs out locally when release fails', async () => {
            rpcSpy.and.resolveTo({ error: { message: 'offline' } });
            await expectAsync(service.signOut()).toBeRejectedWithError(AuthMessages.ServiceUnavailable);
            expect(authSpy.signOut).toHaveBeenCalledWith({ scope: 'local' });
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

    describe('updateEmail', () => {
        it('should PATCH our server with a bearer token and the new email', fakeAsync(() => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken }, error: null });
            let resolved = false;

            void service.updateEmail('new@example.test').then(() => (resolved = true));
            tick();

            const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/email'));
            expect(req.request.method).toBe('PATCH');
            expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
            expect(req.request.body).toEqual({ email: 'new@example.test' });
            req.flush(null);
            tick();

            expect(resolved).toBeTrue();
        }));

        it('should throw ProfileUpdateError when there is no session', fakeAsync(() => {
            authSpy.getSession.and.resolveTo({ data: { session: null }, error: null });

            let failure: Error | undefined;
            void service.updateEmail('new@example.test').catch((err: Error) => (failure = err));
            tick();

            expect(failure?.message).toBe(AuthMessages.ProfileUpdateError);
        }));

        it('should throw ProfileUpdateError when the server request fails', fakeAsync(() => {
            authSpy.getSession.and.resolveTo({ data: { session: mockSessionWithToken }, error: null });

            let failure: Error | undefined;
            void service.updateEmail('new@example.test').catch((err: Error) => (failure = err));
            tick();

            const req = httpMock.expectOne((r) => r.url.endsWith('/api/auth/email'));
            req.flush(null, { status: 500, statusText: 'Server Error' });
            tick();

            expect(failure?.message).toBe(AuthMessages.ProfileUpdateError);
        }));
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
