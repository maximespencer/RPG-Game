import { AuthService } from '@app/services/auth/auth.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway, DISCONNECT_GRACE_PERIOD_MS } from './chatbox.gateway';

describe('ChatboxGateway', () => {
    let gateway: ChatboxGateway;
    let authService: { verifyAccessToken: jest.Mock; releaseSessionForUser: jest.Mock };

    const mockServerTo = { emit: jest.fn() };
    const mockServer: Partial<Server> = {
        to: jest.fn().mockReturnValue(mockServerTo),
    };

    const mockClient: Partial<Socket> = {
        id: 'socket123',
        join: jest.fn(),
        emit: jest.fn(),
        to: jest.fn().mockReturnValue(mockServerTo),
        rooms: new Set<string>(),
        data: {},
    };

    beforeEach(async () => {
        authService = { verifyAccessToken: jest.fn(), releaseSessionForUser: jest.fn().mockResolvedValue(undefined) };
        (mockClient.rooms as Set<string>).clear();
        mockClient.data = {};

        const module: TestingModule = await Test.createTestingModule({
            providers: [ChatboxGateway, { provide: AuthService, useValue: authService }],
        }).compile();

        gateway = module.get<ChatboxGateway>(ChatboxGateway);
        gateway.server = mockServer as Server;

        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    afterEach(() => gateway.onModuleDestroy());

    describe('handleMessage', () => {
        it('should emit ReceiveMessage with the roomId and message to the correct room when the sender is a member', () => {
            const roomId = 'room1';
            const message = { content: 'hello', sender: 'p1', time: new Date().toISOString() };
            const broadcast: ChatBroadcast = { roomId, message };
            (mockClient.rooms as Set<string>).add(roomId);

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).toHaveBeenCalledWith(roomId);
            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, broadcast);
        });

        it('should emit to multiple calls if needed', () => {
            const roomId = 'room2';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast1: ChatBroadcast = { roomId, message: { content: 'msg1', sender: 'p1', time: 't1' } };
            const broadcast2: ChatBroadcast = { roomId, message: { content: 'msg2', sender: 'p2', time: 't2' } };

            gateway.handleMessage(mockClient as Socket, broadcast1);
            gateway.handleMessage(mockClient as Socket, broadcast2);

            expect(mockServer.to).toHaveBeenCalledTimes(2);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(1, ChatEvents.ReceiveMessage, broadcast1);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(2, ChatEvents.ReceiveMessage, broadcast2);
        });

        it('should not relay a message when the sender is not a member of the target room', () => {
            const roomId = 'general';
            const broadcast: ChatBroadcast = { roomId, message: { content: 'spoofed', sender: 'FakeAdmin', time: 't1' } };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).not.toHaveBeenCalled();
            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        it('should not relay an empty or whitespace-only message', () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = { roomId, message: { content: '   ', sender: 'p1', time: 't1' } };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        it('should not relay a message longer than the maximum allowed length', () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = {
                roomId,
                message: { content: 'x'.repeat(MAX_MESSAGE_LENGTH + 1), sender: 'p1', time: 't1' },
            };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        it('should relay a message exactly at the maximum allowed length', () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = {
                roomId,
                message: { content: 'x'.repeat(MAX_MESSAGE_LENGTH), sender: 'p1', time: 't1' },
            };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, broadcast);
        });
    });

    describe('handleJoinGeneral', () => {
        it('does not register a socket disconnected during token verification', async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');
            const closed = { ...mockClient, connected: false, data: {} } as Socket;
            await gateway.handleJoinGeneral(closed, { accessToken: 'valid-token' });
            expect(closed.join).not.toHaveBeenCalled();
            expect(closed.data.userId).toBeUndefined();
        });

        it('rejects switching accounts on an already registered socket', async () => {
            mockClient.data.userId = 'user-1';
            authService.verifyAccessToken.mockResolvedValue('user-2');
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'another-token' });
            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.data.userId).toBe('user-1');
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });

        it('should join the general channel and confirm when the token is valid', async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            expect(authService.verifyAccessToken).toHaveBeenCalledWith('valid-token');
            expect(mockClient.join).toHaveBeenCalledWith(GENERAL_CHANNEL_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
        });

        it('should reject and not join when the token is invalid', async () => {
            authService.verifyAccessToken.mockRejectedValue(new Error('invalid'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'bad-token' });

            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });

        it('should reject when no token is provided', async () => {
            authService.verifyAccessToken.mockRejectedValue(new Error('missing token'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: '' });

            expect(authService.verifyAccessToken).toHaveBeenCalledWith('');
            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });
    });

    describe('handleWatchSession', () => {
        it('identifies a socket without joining chat and releases it after disconnection', async () => {
            jest.useFakeTimers();
            try {
                authService.verifyAccessToken.mockResolvedValue('user-1');
                expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' })).toEqual({ ok: true });
                expect(authService.verifyAccessToken).toHaveBeenCalledWith('valid-token');
                expect(mockClient.join).not.toHaveBeenCalled();
                expect(mockClient.emit).not.toHaveBeenCalled();
                gateway.handleDisconnect(mockClient as Socket);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS - 1);
                expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
                await jest.advanceTimersByTimeAsync(1);
                expect(authService.releaseSessionForUser).toHaveBeenCalledWith('user-1');
            } finally {
                jest.useRealTimers();
            }
        });

        it('rejects an invalid token, an account switch, or a socket lost during verification', async () => {
            authService.verifyAccessToken.mockRejectedValueOnce(new Error('invalid'));
            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'invalid' })).toEqual({ ok: false });
            expect(mockClient.data.userId).toBeUndefined();
            authService.verifyAccessToken.mockResolvedValue('user-1');
            const closed = { ...mockClient, connected: false, data: {} } as Socket;
            expect(await gateway.handleWatchSession(closed, { accessToken: 'valid' })).toEqual({ ok: false });
            expect(closed.data.userId).toBeUndefined();
            mockClient.data.userId = 'user-2';
            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid' })).toEqual({ ok: false });
            expect(mockClient.data.userId).toBe('user-2');
        });

        it('counts the presence socket together with existing heavy chat sockets', async () => {
            jest.useFakeTimers();
            try {
                authService.verifyAccessToken.mockResolvedValue('user-1');
                await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid' });
                const heavy = { ...mockClient, id: 'heavy-socket', data: {} } as Socket;
                await gateway.handleJoinGeneral(heavy, { accessToken: 'valid' });
                gateway.handleDisconnect(mockClient as Socket);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
                expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
                gateway.handleDisconnect(heavy);
                await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
                expect(authService.releaseSessionForUser).toHaveBeenCalledTimes(1);
            } finally {
                jest.useRealTimers();
            }
        });
    });

    describe('handleDisconnect', () => {
        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            gateway.onModuleDestroy();
            jest.useRealTimers();
        });

        it('a rejected token never schedules a release', async () => {
            authService.verifyAccessToken.mockRejectedValue(new Error('invalid token'));
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'invalid-token' });
            gateway.handleDisconnect(mockClient as Socket);
            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('handles a database failure during deferred release', async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');
            authService.releaseSessionForUser.mockRejectedValue(new Error('offline'));
            const warning = jest.spyOn(gateway['logger'], 'warn').mockImplementation(() => undefined);
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });
            gateway.handleDisconnect(mockClient as Socket);
            await jest.advanceTimersByTimeAsync(DISCONNECT_GRACE_PERIOD_MS);
            expect(warning).toHaveBeenCalled();
        });

        it('should do nothing for a socket that never joined the general channel', () => {
            gateway.handleDisconnect(mockClient as Socket);

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it("should release the session after the grace period once the user's last socket disconnects", async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS - 1);
            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            expect(authService.releaseSessionForUser).toHaveBeenCalledWith('user-1');
        });

        it('should cancel the pending release when the same user reconnects within the grace period', async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);

            const reconnectedClient: Partial<Socket> = { ...mockClient, id: 'socket456', data: {} };
            await gateway.handleJoinGeneral(reconnectedClient as Socket, { accessToken: 'valid-token' });

            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });

        it('should not release when one of several sockets for the same user disconnects', async () => {
            authService.verifyAccessToken.mockResolvedValue('user-1');
            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            const secondClient: Partial<Socket> = { ...mockClient, id: 'socket456', data: {} };
            await gateway.handleJoinGeneral(secondClient as Socket, { accessToken: 'valid-token' });

            gateway.handleDisconnect(mockClient as Socket);
            jest.advanceTimersByTime(DISCONNECT_GRACE_PERIOD_MS);

            expect(authService.releaseSessionForUser).not.toHaveBeenCalled();
        });
    });
});
