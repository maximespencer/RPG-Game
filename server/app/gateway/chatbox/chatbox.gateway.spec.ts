import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway } from './chatbox.gateway';
import { AuthServiceMock, createGatewayHarness, sessionOf } from './chatbox.gateway.test-setup';

// Message relay and the plain accept/reject paths. Everything about session ownership, renewal
// and release lives in chatbox.gateway.session.spec.ts.
describe('ChatboxGateway', () => {
    let gateway: ChatboxGateway;
    let authService: AuthServiceMock;
    let mockClient: Partial<Socket>;
    let mockServer: Partial<Server>;
    let mockServerTo: { emit: jest.Mock };

    beforeEach(async () => {
        ({ gateway, authService, mockClient, mockServer, mockServerTo } = await createGatewayHarness());
    });

    afterEach(() => gateway.onModuleDestroy());

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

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
        it('should join the general channel and confirm when the token is valid', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            expect(authService.verifySession).toHaveBeenCalledWith('valid-token');
            expect(mockClient.join).toHaveBeenCalledWith(GENERAL_CHANNEL_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
        });

        it('should reject and not join when the token is invalid', async () => {
            authService.verifySession.mockRejectedValue(new Error('invalid'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'bad-token' });

            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });

        it('should reject when no token is provided', async () => {
            authService.verifySession.mockRejectedValue(new Error('missing token'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: '' });

            expect(authService.verifySession).toHaveBeenCalledWith('');
            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });

        it('should not register a socket that died while its token was being verified', async () => {
            authService.verifySession.mockResolvedValue(sessionOf('user-1'));
            const closed = { ...mockClient, connected: false, data: {} } as Socket;

            await gateway.handleJoinGeneral(closed, { accessToken: 'valid-token' });

            expect(closed.join).not.toHaveBeenCalled();
            expect(closed.data.userId).toBeUndefined();
        });

        it('should refuse to re-authenticate an already identified socket as another account', async () => {
            mockClient.data = { userId: 'user-1' };
            authService.verifySession.mockResolvedValue(sessionOf('user-2'));

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'other-token' });

            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.data.userId).toBe('user-1');
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });
    });
});
