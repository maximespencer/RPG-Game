import { AuthEvents } from '@app/constants/auth-events';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService, SessionStatus } from './auth.service';

const getUser = jest.fn();
const deleteUser = jest.fn();
const updateUserById = jest.fn();
const update = jest.fn();
const updateEq = jest.fn();
const rpc = jest.fn();
const from = jest.fn();
const select = jest.fn();
const selectIn = jest.fn();
const storageList = jest.fn();
const storageRemove = jest.fn();
const selectMaybeSingle = jest.fn();
const getPublicUrl = jest.fn();

jest.mock('@supabase/supabase-js', () => ({
    createClient: jest.fn(() => ({
        auth: {
            getUser,
            admin: { deleteUser, updateUserById },
        },
        from: (table: string) => {
            from(table);
            return { update, select };
        },
        storage: {
            from: jest.fn(() => ({
                list: storageList,
                remove: storageRemove,
                getPublicUrl,
            })),
        },
        rpc,
    })),
}));

// A JWT is three dot-separated base64url segments; only the middle one is read here.
const tokenWithClaims = (claims: Record<string, unknown>): string => `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

describe('AuthService', () => {
    let service: AuthService;
    const eventEmitter = { emit: jest.fn() };

    beforeEach(async () => {
        getUser.mockReset();
        deleteUser.mockReset();
        updateUserById.mockReset();
        update.mockReset();
        updateEq.mockReset();
        rpc.mockReset();
        eventEmitter.emit.mockReset();
        from.mockReset();
        select.mockReset();
        selectIn.mockReset();
        select.mockReturnValue({ in: selectIn, eq: () => ({ maybeSingle: selectMaybeSingle }) });
        selectMaybeSingle.mockReset();
        getPublicUrl.mockReset();
        storageList.mockReset();
        storageRemove.mockReset();
        update.mockReturnValue({ eq: updateEq });
        rpc.mockResolvedValue({ data: null, error: null });
        storageList.mockResolvedValue({ data: [], error: null });
        storageRemove.mockResolvedValue({ data: [], error: null });

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                SupabaseAdminService,
                {
                    provide: ConfigService,
                    useValue: { get: jest.fn().mockReturnValue('test-value') },
                },
                { provide: EventEmitter2, useValue: eventEmitter },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    it('should delete the auth.users row for a valid access token', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });

        await service.deleteAccount('valid-token');

        expect(getUser).toHaveBeenCalledWith('valid-token');
        expect(deleteUser).toHaveBeenCalledWith('user-1');
    });

    it('should announce the deleted account so its maps are removed (3.6.2.20)', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });

        await service.deleteAccount('valid-token');

        expect(eventEmitter.emit).toHaveBeenCalledWith(AuthEvents.AccountDeleted, 'user-1');
    });

    it('should not announce anything when Supabase refuses the deletion', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: { message: 'failed' } });

        await expect(service.deleteAccount('valid-token')).rejects.toThrow(InternalServerErrorException);
        expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException when the token cannot be resolved to a user', async () => {
        getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });

        await expect(service.deleteAccount('bad-token')).rejects.toThrow(UnauthorizedException);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('should throw InternalServerErrorException when admin.deleteUser fails', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: { message: 'failed' } });

        await expect(service.deleteAccount('valid-token')).rejects.toThrow(InternalServerErrorException);
        expect(storageList).not.toHaveBeenCalled();
    });

    it("should remove the deleted account's avatar files from storage", async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });
        storageList.mockResolvedValue({ data: [{ name: 'avatar.jpg' }], error: null });

        await service.deleteAccount('valid-token');

        expect(storageList).toHaveBeenCalledWith('user-1');
        expect(storageRemove).toHaveBeenCalledWith(['user-1/avatar.jpg']);
    });

    it('should not attempt removal when the account has no avatar files', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });
        storageList.mockResolvedValue({ data: [], error: null });

        await service.deleteAccount('valid-token');

        expect(storageRemove).not.toHaveBeenCalled();
    });

    it('should not let a storage listing failure fail the account deletion', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });
        storageList.mockResolvedValue({ data: null, error: { message: 'boom' } });

        await expect(service.deleteAccount('valid-token')).resolves.toBeUndefined();
        expect(storageRemove).not.toHaveBeenCalled();
    });

    it('should not let a storage removal exception fail the account deletion', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
        deleteUser.mockResolvedValue({ error: null });
        storageList.mockResolvedValue({ data: [{ name: 'avatar.jpg' }], error: null });
        storageRemove.mockRejectedValue(new Error('boom'));

        await expect(service.deleteAccount('valid-token')).resolves.toBeUndefined();
    });

    describe('updateEmail', () => {
        it('should force-confirm the new email via the admin client', async () => {
            updateUserById.mockResolvedValue({ error: null });

            await service.updateEmail('user-1', 'new@test.com');

            // eslint-disable-next-line @typescript-eslint/naming-convention -- email_confirm is the Supabase admin API's field name
            expect(updateUserById).toHaveBeenCalledWith('user-1', { email: 'new@test.com', email_confirm: true });
        });

        it('should throw InternalServerErrorException when Supabase refuses the update', async () => {
            updateUserById.mockResolvedValue({ error: { message: 'failed' } });

            await expect(service.updateEmail('user-1', 'new@test.com')).rejects.toThrow(InternalServerErrorException);
        });
    });

    describe('verifyAccessToken', () => {
        it('should return the user id for a valid access token', async () => {
            getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });

            await expect(service.verifyAccessToken('valid-token')).resolves.toBe('user-1');
            expect(getUser).toHaveBeenCalledWith('valid-token');
        });

        it('should throw UnauthorizedException when the token cannot be resolved to a user', async () => {
            getUser.mockResolvedValue({ data: { user: null }, error: { message: 'invalid' } });

            await expect(service.verifyAccessToken('bad-token')).rejects.toThrow(UnauthorizedException);
        });

        it('should throw UnauthorizedException when no token is provided', async () => {
            await expect(service.verifyAccessToken('')).rejects.toThrow(UnauthorizedException);
            expect(getUser).not.toHaveBeenCalled();
        });
    });

    describe('verifySession', () => {
        it('should return the user id together with the login that the token belongs to', async () => {
            getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
            // eslint-disable-next-line @typescript-eslint/naming-convention -- session_id is the GoTrue claim name
            const token = tokenWithClaims({ sub: 'user-1', session_id: 'auth-session-1' });

            await expect(service.verifySession(token)).resolves.toEqual({ userId: 'user-1', authSessionId: 'auth-session-1' });
        });

        it('should fall back to account-wide fencing when the token carries no session claim', async () => {
            getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });

            await expect(service.verifySession(tokenWithClaims({ sub: 'user-1' }))).resolves.toEqual({
                userId: 'user-1',
                authSessionId: null,
            });
        });

        it('should not throw on a token whose payload is not decodable', async () => {
            getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });

            await expect(service.verifySession('not-a-jwt')).resolves.toEqual({ userId: 'user-1', authSessionId: null });
        });
    });

    describe('sessionStatus', () => {
        it('should report how this login stands with its account', async () => {
            rpc.mockResolvedValue({ data: 'current', error: null });

            await expect(service.sessionStatus('user-1', 'auth-session-1')).resolves.toBe(SessionStatus.Current);
            expect(rpc).toHaveBeenCalledWith('session_status', {
                /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
                p_user_id: 'user-1',
                p_auth_session_id: 'auth-session-1',
                /* eslint-enable @typescript-eslint/naming-convention */
            });
        });

        it('should tell a takeover from a lapsed lease', async () => {
            rpc.mockResolvedValueOnce({ data: 'superseded', error: null }).mockResolvedValueOnce({ data: 'expired', error: null });

            await expect(service.sessionStatus('user-1', 'stale')).resolves.toBe(SessionStatus.Superseded);
            await expect(service.sessionStatus('user-1', 'stale')).resolves.toBe(SessionStatus.Expired);
        });

        // Throwing, not guessing: the caller has to tell "lost the account" from "could not find
        // out", because only the first justifies signing a user out.
        it('should throw when the database cannot be reached', async () => {
            rpc.mockResolvedValue({ data: null, error: { message: 'unreachable' } });

            await expect(service.sessionStatus('user-1', 'auth-session-1')).rejects.toThrow(InternalServerErrorException);
        });

        it('should throw on a verdict it does not know', async () => {
            rpc.mockResolvedValue({ data: 'unknown', error: null });

            await expect(service.sessionStatus('user-1', 'auth-session-1')).rejects.toThrow(InternalServerErrorException);
        });
    });

    describe('touchSessions', () => {
        it('should renew every given session in one call and return the refused ones', async () => {
            rpc.mockResolvedValue({ data: ['user-2'], error: null });

            const refused = await service.touchSessions([
                { userId: 'user-1', authSessionId: 'a' },
                { userId: 'user-2', authSessionId: 'b' },
            ]);

            expect(rpc).toHaveBeenCalledWith('touch_sessions', {
                // eslint-disable-next-line @typescript-eslint/naming-convention -- Postgres RPC parameter name
                p_sessions: [
                    { userId: 'user-1', authSessionId: 'a' },
                    { userId: 'user-2', authSessionId: 'b' },
                ],
            });
            expect(refused).toEqual(['user-2']);
        });

        it('should not call the database when nothing is connected', async () => {
            await expect(service.touchSessions([])).resolves.toEqual([]);
            expect(rpc).not.toHaveBeenCalled();
        });

        it('should throw InternalServerErrorException when the renewal fails', async () => {
            rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

            await expect(service.touchSessions([{ userId: 'user-1', authSessionId: 'a' }])).rejects.toThrow(InternalServerErrorException);
        });
    });

    describe('releaseSessionForUser', () => {
        it('should release only the lease belonging to the given login', async () => {
            rpc.mockResolvedValue({ data: true, error: null });

            await service.releaseSessionForUser('user-1', 'auth-session-1');

            expect(rpc).toHaveBeenCalledWith('release_session_for', {
                /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
                p_user_id: 'user-1',
                p_auth_session_id: 'auth-session-1',
                /* eslint-enable @typescript-eslint/naming-convention */
            });
        });

        it('should throw InternalServerErrorException when the release fails', async () => {
            rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

            await expect(service.releaseSessionForUser('user-1', 'auth-session-1')).rejects.toThrow(InternalServerErrorException);
        });
    });
    describe('getAccountIdentity', () => {
        it('returns the username, the predefined avatar and the username color', async () => {
            selectMaybeSingle.mockResolvedValue({
                /* eslint-disable @typescript-eslint/naming-convention -- Supabase column names */
                data: { username: 'alice', avatar: 'assets/profile-avatars/profile3.webp', custom_avatar_path: null, name_color: 'name-color-gold' },
                /* eslint-enable @typescript-eslint/naming-convention */
                error: null,
            });

            await expect(service.getAccountIdentity('u1')).resolves.toEqual({
                username: 'alice',
                avatar: 'assets/profile-avatars/profile3.webp',
                nameColor: 'name-color-gold',
            });
            expect(from).toHaveBeenCalledWith('profiles');
            expect(getPublicUrl).not.toHaveBeenCalled();
        });

        it('returns the public URL of an uploaded photo instead of the predefined avatar', async () => {
            selectMaybeSingle.mockResolvedValue({
                // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is a Supabase column name
                data: { username: 'alice', avatar: 'assets/profile-avatars/profile3.webp', custom_avatar_path: 'u1/a.png' },
                error: null,
            });
            getPublicUrl.mockReturnValue({ data: { publicUrl: 'https://cdn/avatars/u1/a.png' } });

            await expect(service.getAccountIdentity('u1')).resolves.toEqual({
                username: 'alice',
                avatar: 'https://cdn/avatars/u1/a.png',
                nameColor: null,
            });
            expect(getPublicUrl).toHaveBeenCalledWith('u1/a.png');
        });

        it.each([
            { data: null, error: { message: 'down' } },
            { data: null, error: null },
        ])('throws when the profile cannot be read (%p)', async (result) => {
            selectMaybeSingle.mockResolvedValue(result);
            await expect(service.getAccountIdentity('u1')).rejects.toBeInstanceOf(InternalServerErrorException);
        });
    });

    describe('getUsernamesByIds', () => {
        it('returns an id → username record from one profiles query', async () => {
            selectIn.mockResolvedValue({
                data: [
                    { id: 'u1', username: 'alice' },
                    { id: 'u2', username: 'bob' },
                ],
                error: null,
            });

            await expect(service.getUsernamesByIds(['u1', 'u2'])).resolves.toEqual({ u1: 'alice', u2: 'bob' });
            expect(from).toHaveBeenCalledWith('profiles');
            expect(select).toHaveBeenCalledWith('id, username');
            expect(selectIn).toHaveBeenCalledWith('id', ['u1', 'u2']);
        });

        it('skips the query when there are no ids', async () => {
            await expect(service.getUsernamesByIds([])).resolves.toEqual({});
            expect(from).not.toHaveBeenCalled();
        });

        it('throws when Supabase fails', async () => {
            selectIn.mockResolvedValue({ data: null, error: { message: 'down' } });
            await expect(service.getUsernamesByIds(['u1'])).rejects.toBeInstanceOf(InternalServerErrorException);
        });
    });
});
