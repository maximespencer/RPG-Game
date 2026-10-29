import { AuthService, SessionContext, SessionStatus } from '@app/services/auth/auth.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Socket } from 'socket.io';
import {
    DISCONNECT_GRACE_PERIOD_MS,
    SESSION_HEARTBEAT_INTERVAL_MS,
    SESSION_PRESENCE_CHANGED_EVENT,
    SessionPresenceService,
} from './session-presence.service';

const AUTH_SESSION_ID = 'auth-session-1';

interface AuthServiceMock {
    verifySession: jest.Mock;
    sessionStatus: jest.Mock;
    touchSessions: jest.Mock;
    releaseSessionForUser: jest.Mock;
}

const sessionOf = (userId: string, authSessionId: string | null = AUTH_SESSION_ID): SessionContext => ({ userId, authSessionId });

// The session lease: who currently owns an account, how it is renewed, and how a client that
// lost it is told. What each gateway does with the verdict lives in the gateways' own suites.
describe('SessionPresenceService', () => {
    let presence: SessionPresenceService;
    let authService: AuthServiceMock;
    let eventEmitter: { emit: jest.Mock };
    let mockClient: Partial<Socket>;

    const otherSocket = (id: string, overrides: Partial<Socket> = {}): Socket => ({ ...mockClient, id, data: {}, ...overrides }) as Socket;

    beforeEach(async () => {
        mockClient = {
            id: 'socket123',
            emit: jest.fn(),
            disconnect: jest.fn(),
            data: {},
        };

        authService = {
            verifySession: jest.fn(),
            sessionStatus: jest.fn().mockResolvedValue(SessionStatus.Current),
            touchSessions: jest.fn().mockResolvedValue([]),
            releaseSessionForUser: jest.fn().mockResolvedValue(undefined),
        };
        eventEmitter = { emit: jest.fn() };

        const module: TestingModule = await Test.createTestingModule({
            providers: [SessionPresenceService, { provide: AuthService, useValue: authService }, { provide: EventEmitter2, useValue: eventEmitter }],
        }).compile();

        presence = module.get(SessionPresenceService);
    });

    afterEach(() => presence.onModuleDestroy());

    describe('identify', () => {
        it('should identify a valid socket and remember whose it is', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));

            expect(await presence.identify(mockClient as Socket, 'valid-token')).toBe(true);
            expect(authService.verifySession).toHaveBeenCalledWith('valid-token');
            expect(mockClient.data.userId).toBe('user-1');
        });

        it('announces the first socket only after its online lease is persisted', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));

            await presence.identify(mockClient as Socket, 'valid-token');
            await Promise.resolve();

            expect(eventEmitter.emit).toHaveBeenCalledWith(SESSION_PRESENCE_CHANGED_EVENT, 'user-1');
        });

        it('should refuse an invalid token without ordering a sign-out', async () => {
            authService.verifySession.mockRejectedValue(new Error('invalid'));

            expect(await presence.identify(mockClient as Socket, 'bad-token')).toBe(false);
            expect(mockClient.data.userId).toBeUndefined();
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(authService.sessionStatus).not.toHaveBeenCalled();
        });

        it('should tell a client that lost the account to sign out instead of merely refusing it', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.sessionStatus.mockResolvedValue(SessionStatus.Superseded);

            expect(await presence.identify(mockClient as Socket, 'valid-but-evicted')).toBe(false);
            expect(authService.sessionStatus).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.data.userId).toBeUndefined();
        });

        // Nobody else took the account: telling this user it was taken over would be false.
        it('should tell a client whose lease lapsed that it expired, not that it was taken over', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.sessionStatus.mockResolvedValue(SessionStatus.Expired);

            expect(await presence.identify(mockClient as Socket, 'valid-but-lapsed')).toBe(false);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionExpired);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.data.userId).toBeUndefined();
        });

        // A database blip is not evidence that anyone lost their account. Signing users out over
        // one would turn a transient outage into a fleet-wide logout.
        it('should refuse without ordering a sign-out when the ownership check cannot be answered', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.sessionStatus.mockRejectedValue(new Error('database unreachable'));
            jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);

            expect(await presence.identify(mockClient as Socket, 'valid-token')).toBe(false);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionExpired);
        });

        it('should not register a socket that died while its token was being verified', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            const closed = otherSocket('socket-closed', { connected: false });

            expect(await presence.identify(closed, 'valid-token')).toBe(false);
            expect(closed.data.userId).toBeUndefined();
            expect(authService.touchSessions).not.toHaveBeenCalled();
        });

        it('should refuse to re-authenticate an already identified socket as another account', async () => {
            mockClient.data = { userId: 'user-1' };
            authService.verifySession.mockResolvedValue(sessionOf('user-2'));

            expect(await presence.identify(mockClient as Socket, 'other-token')).toBe(false);
            expect(mockClient.data.userId).toBe('user-1');
        });

        it('should count every socket of the same login together', async () => {
            jest.useFakeTimers();
            try {
                authService.verifySession.mockResolvedValue(sessionOf('user-1'));
                await presence.identify(mockClient as Socket, 'valid-token');

                const chatSocket = otherSocket('socket456');
                await presence.identify(chatSocket, 'valid-token');

                presence.forget(mockClient as Socket);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
                expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

                presence.forget(chatSocket);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
                expect(authService.releaseSessionForUser).toHaveBeenCalledTimes(1);
            } finally {
                jest.useRealTimers();
            }
        });
    });

    describe('session heartbeat', () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('should renew the lease as soon as the first socket identifies, not at the next tick', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));

            await presence.identify(mockClient as Socket, 'valid-token');

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should not re-renew when a second socket joins an already tracked login', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockClear();

            await presence.identify(otherSocket('socket456'), 'valid-token');

            expect(authService.touchSessions).not.toHaveBeenCalled();
        });

        it('should survive the initial renewal failing', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.touchSessions.mockRejectedValue(new Error('offline'));
            const warn = jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);

            expect(await presence.identify(mockClient as Socket, 'valid-token')).toBe(true);
            await Promise.resolve();

            expect(warn).toHaveBeenCalled();
        });

        it('should renew the lease of every identified socket', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should revoke and disconnect a session another device took over', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockResolvedValue(['user-1']);
            authService.sessionStatus.mockResolvedValue(SessionStatus.Superseded);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.sessionStatus).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.disconnect).toHaveBeenCalledWith(true);
        });

        it('should disconnect a session whose lease lapsed as expired, not taken over', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockResolvedValue(['user-1']);
            authService.sessionStatus.mockResolvedValue(SessionStatus.Expired);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionExpired);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.disconnect).toHaveBeenCalledWith(true);
        });

        it('should not claim a takeover when the reason for a refused renewal cannot be found out', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockResolvedValue(['user-1']);
            authService.sessionStatus.mockRejectedValue(new Error('database unreachable'));
            jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionExpired);
        });

        it('should keep renewing the lease during the grace period after the last socket is gone', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            presence.forget(mockClient as Socket);
            authService.touchSessions.mockClear();

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should stop renewing a lapsed lease in the grace period and still release it', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            presence.forget(mockClient as Socket);
            authService.touchSessions.mockResolvedValue(['user-1']);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);
            authService.touchSessions.mockClear();
            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
            expect(authService.releaseSessionForUser).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
        });

        it('should never release the lease of the client that took the account over', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockResolvedValue(['user-1']);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);
            presence.forget(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should keep everyone connected when the renewal call itself fails', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            authService.touchSessions.mockRejectedValue(new Error('offline'));
            jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(mockClient.disconnect).not.toHaveBeenCalled();
        });

        it('should stop heartbeating once the last socket is released and resume on the next identify', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');

            presence.forget(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
            authService.touchSessions.mockClear();
            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS * 2);
            expect(authService.touchSessions).not.toHaveBeenCalled();

            await presence.identify(otherSocket('socket999'), 'valid-token');
            authService.touchSessions.mockClear();
            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should renew a login whose token carries no session claim exactly once', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1', null));
            await presence.identify(mockClient as Socket, 'legacy-token');

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: null }]);
        });

        it('should not schedule a release for a socket that re-identifies with the same login', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            await presence.identify(mockClient as Socket, 'valid-token');

            presence.forget(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).toHaveBeenCalledTimes(1);
        });

        it('should drop every pending release when the module is torn down', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            presence.forget(mockClient as Socket);
            authService.touchSessions.mockClear();

            presence.onModuleDestroy();
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS * 2);

            // Shutting down is not a signal that anyone logged out: the leases outlive this
            // process and expire on their own if nothing renews them.
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
            expect(authService.touchSessions).not.toHaveBeenCalled();
        });

        it('should evict the previous login when the same account is claimed by another device', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1', 'auth-session-old'));
            await presence.identify(mockClient as Socket, 'old-token');

            const newDevice = otherSocket('socket789', { emit: jest.fn(), disconnect: jest.fn() });
            authService.verifySession.mockResolvedValue(sessionOf('user-1', 'auth-session-new'));
            await presence.identify(newDevice, 'new-token');

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.disconnect).toHaveBeenCalledWith(true);
            expect(newDevice.disconnect).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);
            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: 'auth-session-new' }]);
        });
    });

    describe('forget', () => {
        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        it('should do nothing for a socket that was never identified', () => {
            presence.forget(mockClient as Socket);

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it("should release the session after the grace period once the user's last socket disconnects", async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');

            presence.forget(mockClient as Socket);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS - 1);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            expect(authService.releaseSessionForUser).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
        });

        it('announces offline presence only after the deferred release succeeds', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            await Promise.resolve();
            eventEmitter.emit.mockClear();

            presence.forget(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(eventEmitter.emit).toHaveBeenCalledWith(SESSION_PRESENCE_CHANGED_EVENT, 'user-1');
        });

        // The deferred release is the one call whose failure nothing retries, so it has to be
        // swallowed and logged rather than thrown into a timer.
        it('should log, not throw, when the deferred release itself fails', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.releaseSessionForUser.mockRejectedValue(new Error('offline'));
            const warning = jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);
            await presence.identify(mockClient as Socket, 'valid-token');

            presence.forget(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(warning).toHaveBeenCalled();
        });

        it('should cancel the pending release when the same user reconnects within the grace period', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');

            presence.forget(mockClient as Socket);
            await presence.identify(otherSocket('socket456'), 'valid-token');

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should not release when one of several sockets for the same user disconnects', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await presence.identify(mockClient as Socket, 'valid-token');
            await presence.identify(otherSocket('socket456'), 'valid-token');

            presence.forget(mockClient as Socket);
            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });
    });

    describe('emitToUser', () => {
        it('emits only to every authenticated socket registered to the target account', async () => {
            authService.verifySession.mockImplementation((token: string) => Promise.resolve(sessionOf(token)));
            const secondTargetSocket = otherSocket('socket456', { emit: jest.fn() });
            const otherUserSocket = otherSocket('socket789', { emit: jest.fn() });
            await presence.identify(mockClient as Socket, 'user-1');
            await presence.identify(secondTargetSocket, 'user-1');
            await presence.identify(otherUserSocket, 'user-2');

            presence.emitToUser('user-1', 'friendsChanged', { kind: 'requestAccepted' });

            expect(mockClient.emit).toHaveBeenCalledWith('friendsChanged', { kind: 'requestAccepted' });
            expect(secondTargetSocket.emit).toHaveBeenCalledWith('friendsChanged', { kind: 'requestAccepted' });
            expect(otherUserSocket.emit).not.toHaveBeenCalledWith('friendsChanged', expect.anything());
        });

        it('does nothing when the target account has no online socket', () => {
            expect(() => presence.emitToUser('offline-user', 'friendsChanged', { kind: 'requestReceived' })).not.toThrow();
        });

        it('continues to other sockets when one socket notification fails', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            mockClient.emit = jest.fn(() => {
                throw new Error('closed transport');
            });
            const healthySocket = otherSocket('socket456', { emit: jest.fn() });
            const warning = jest.spyOn(presence['logger'], 'warn').mockImplementation(() => undefined);
            await presence.identify(mockClient as Socket, 'valid-token');
            await presence.identify(healthySocket, 'valid-token');

            expect(() => presence.emitToUser('user-1', 'friendsChanged', { kind: 'friendRemoved' })).not.toThrow();
            expect(healthySocket.emit).toHaveBeenCalledWith('friendsChanged', { kind: 'friendRemoved' });
            expect(warning).toHaveBeenCalled();
        });
    });
});
