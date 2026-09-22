import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { Socket } from 'socket.io';
import { ChatboxGateway, DISCONNECT_GRACE_PERIOD_MS, SESSION_HEARTBEAT_INTERVAL_MS } from './chatbox.gateway';
import { AUTH_SESSION_ID, AuthServiceMock, createGatewayHarness, sessionOf } from './chatbox.gateway.test-setup';

// The session lease: who currently owns an account, how the gateway renews it, and how a client
// that lost it is told. Chat relay and plain join/reject live in chatbox.gateway.spec.ts.
describe('ChatboxGateway session lease', () => {
    let gateway: ChatboxGateway;
    let authService: AuthServiceMock;
    let mockClient: Partial<Socket>;
    let liveSockets: Map<string, Partial<Socket>>;

    beforeEach(async () => {
        ({ gateway, authService, mockClient, liveSockets } = await createGatewayHarness());
    });

    afterEach(() => gateway.onModuleDestroy());

    describe('session ownership at join time', () => {
        it('should tell a client that lost the account to sign out instead of merely refusing it', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.isCurrentSession.mockResolvedValue(false);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-but-evicted' });

            expect(authService.isCurrentSession).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.data.userId).toBeUndefined();
        });

        it('should refuse an evicted presence socket and tell it to sign out', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.isCurrentSession.mockResolvedValue(false);

            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-but-evicted' })).toEqual({ ok: false });
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
        });

        // A database blip is not evidence that anyone lost their account. Signing users out over
        // one would turn a transient outage into a fleet-wide logout.
        it('should refuse without ordering a sign-out when the ownership check cannot be answered', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.isCurrentSession.mockRejectedValue(new Error('database unreachable'));
            jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
        });

        it('should not order a sign-out when the token itself is simply invalid', async () => {
            authService.verifySession.mockRejectedValue(new Error('invalid'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'bad-token' });

            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(authService.isCurrentSession).not.toHaveBeenCalled();
        });
    });

    describe('handleWatchSession', () => {
        it('should identify a socket for presence without joining any room', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));

            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' })).toEqual({ ok: true });
            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.data.userId).toBe('user-1');
        });

        it('should refuse an invalid token', async () => {
            authService.verifySession.mockRejectedValue(new Error('invalid'));

            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'bad' })).toEqual({ ok: false });
            expect(mockClient.data.userId).toBeUndefined();
        });

        it('should count a presence socket together with the same user\'s chat sockets', async () => {
            jest.useFakeTimers();
            try {
                authService.verifySession.mockResolvedValue(sessionOf('user-1'));
                await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' });

                const chatSocket = { ...mockClient, id: 'socket456', data: {} } as Socket;
                liveSockets.set(chatSocket.id, chatSocket);
                await gateway.handleJoinGeneral(chatSocket, { accessToken: 'valid-token' });

                gateway.handleDisconnect(mockClient as Socket);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
                expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

                gateway.handleDisconnect(chatSocket);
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

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should not re-renew when a second socket joins an already tracked login', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' });
            authService.touchSessions.mockClear();

            const second: Partial<Socket> = { ...mockClient, id: 'socket456', data: {} };
            await gateway.handleJoinGeneral(second as Socket, { accessToken: 'valid-token' });

            expect(authService.touchSessions).not.toHaveBeenCalled();
        });

        it('should survive the initial renewal failing', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.touchSessions.mockRejectedValue(new Error('offline'));
            const warn = jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            await Promise.resolve();

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
            expect(warn).toHaveBeenCalled();
        });

        it('should renew the lease of every identified socket', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should revoke and disconnect a session the database refuses to renew', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            authService.touchSessions.mockResolvedValue(['user-1']);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.disconnect).toHaveBeenCalledWith(true);
        });

        it('should never release the lease of the client that took the account over', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            authService.touchSessions.mockResolvedValue(['user-1']);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);
            gateway.handleDisconnect(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should keep everyone connected when the renewal call itself fails', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            authService.touchSessions.mockRejectedValue(new Error('offline'));
            jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(mockClient.disconnect).not.toHaveBeenCalled();
        });

        it('should stop heartbeating once the last socket is gone and resume on the next join', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            authService.touchSessions.mockClear();
            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS * 2);
            expect(authService.touchSessions).not.toHaveBeenCalled();

            const rejoined: Partial<Socket> = { ...mockClient, id: 'socket999', data: {} };
            await gateway.handleJoinGeneral(rejoined as Socket, { accessToken: 'valid-token' });
            authService.touchSessions.mockClear();
            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: AUTH_SESSION_ID }]);
        });

        it('should renew a login whose token carries no session claim exactly once', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1', null));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'legacy-token' });

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);

            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: null }]);
        });

        it('should not schedule a release for a socket that re-identifies with the same login', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' });
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).toHaveBeenCalledTimes(1);
        });

        it('should drop every pending release when the module is torn down', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            gateway.handleDisconnect(mockClient as Socket);
            authService.touchSessions.mockClear();

            gateway.onModuleDestroy();
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS * 2);

            // Shutting down is not a signal that anyone logged out: the leases outlive this
            // process and expire on their own if nothing renews them.
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
            expect(authService.touchSessions).not.toHaveBeenCalled();
        });

        it('should evict the previous login when the same account is claimed by another device', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1', 'auth-session-old'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'old-token' });

            const newDevice: Partial<Socket> = { ...mockClient, id: 'socket789', emit: jest.fn(), disconnect: jest.fn(), data: {} };
            liveSockets.set(newDevice.id as string, newDevice);
            authService.verifySession.mockResolvedValue(sessionOf('user-1', 'auth-session-new'));
            await gateway.handleJoinGeneral(newDevice as Socket, { accessToken: 'new-token' });

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.SessionRevoked);
            expect(mockClient.disconnect).toHaveBeenCalledWith(true);

            await jest.advanceTimersByTimeAsync(SESSION_HEARTBEAT_INTERVAL_MS);
            expect(authService.touchSessions).toHaveBeenCalledWith([{ userId: 'user-1', authSessionId: 'auth-session-new' }]);
        });
    });

    describe('handleDisconnect', () => {
        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it('should do nothing for a socket that never joined the general channel', () => {
            gateway.handleDisconnect(mockClient as Socket);

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should release the session after the grace period once the user\'s last socket disconnects', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS - 1);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            expect(authService.releaseSessionForUser).toHaveBeenCalledWith('user-1', AUTH_SESSION_ID);
        });

        // Ported from main's gateway suite: the deferred release is the one call whose failure
        // nothing retries, so it has to be swallowed and logged rather than thrown into a timer.
        it('should log, not throw, when the deferred release itself fails', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            authService.releaseSessionForUser.mockRejectedValue(new Error('offline'));
            const warning = jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);

            expect(warning).toHaveBeenCalled();
        });

        it('should cancel the pending release when the same user reconnects within the grace period', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);

            const reconnectedClient: Partial<Socket> = { ...mockClient, id: 'socket456', data: {} };
            await gateway.handleJoinGeneral(reconnectedClient as Socket, { accessToken: 'valid-token' });

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should not release when one of several sockets for the same user disconnects', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            const secondClient: Partial<Socket> = { ...mockClient, id: 'socket456', data: {} };
            await gateway.handleJoinGeneral(secondClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });
});
});
