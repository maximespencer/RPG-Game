import { AuthService } from '@app/services/auth/auth.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway } from './chatbox.gateway';

// What the server relays: the client's message, plus who sent it as the server knows it.
const relayed = (broadcast: ChatBroadcast, senderId?: string) => ({
    roomId: broadcast.roomId,
    message: {
        ...broadcast.message,
        senderId,
        senderAvatar: broadcast.message.senderAvatar ?? null,
        senderNameColor: broadcast.message.senderNameColor ?? null,
    },
});

// Message relay and what joining the general channel does with the presence verdict. Session
// ownership, renewal and release live in session-presence.service.spec.ts.
describe('ChatboxGateway', () => {
    let gateway: ChatboxGateway;
    let presence: { identify: jest.Mock };
    let roomsService: { findGameByRoomId: jest.Mock };
    let authService: { getAccountIdentity: jest.Mock };
    let mockClient: Partial<Socket>;
    let mockServer: Partial<Server>;
    let mockServerTo: { emit: jest.Mock };

    beforeEach(async () => {
        mockServerTo = { emit: jest.fn() };
        mockServer = { to: jest.fn().mockReturnValue(mockServerTo) };
        mockClient = {
            id: 'socket123',
            join: jest.fn(),
            emit: jest.fn(),
            rooms: new Set<string>(),
            data: {},
        };
        presence = { identify: jest.fn() };
        roomsService = { findGameByRoomId: jest.fn() };
        authService = { getAccountIdentity: jest.fn() };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ChatboxGateway,
                { provide: SessionPresenceService, useValue: presence },
                { provide: RoomsService, useValue: roomsService },
                { provide: AuthService, useValue: authService },
            ],
        }).compile();

        gateway = module.get(ChatboxGateway);
        gateway.server = mockServer as Server;
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('sender identity', () => {
        it('should stamp the socket account as senderId, overwriting whatever the client sent', () => {
            mockClient.data = { userId: 'user-1' };
            (mockClient.rooms as Set<string>).add('room1');
            const broadcast: ChatBroadcast = {
                roomId: 'room1',
                message: { content: 'hi', sender: 'alice', time: 't', senderId: 'someone-else', senderAvatar: 'profile2.webp' },
            };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, {
                roomId: 'room1',
                message: { content: 'hi', sender: 'alice', time: 't', senderId: 'user-1', senderAvatar: 'profile2.webp', senderNameColor: null },
            });
        });

        it('should drop an avatar that is not a string', () => {
            (mockClient.rooms as Set<string>).add('room1');
            const message = { content: 'hi', sender: 'alice', time: 't', senderAvatar: { src: 'x' } } as unknown as ChatBroadcast['message'];

            gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message });

            expect(mockServerTo.emit.mock.calls[0][1].message.senderAvatar).toBeNull();
        });

        it('should relay a username color the boutique sells, and drop any other', () => {
            (mockClient.rooms as Set<string>).add('room1');
            const message = (senderNameColor: string) => ({ content: 'hi', sender: 'alice', time: 't', senderNameColor });

            gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message: message('name-color-gold') });
            gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message: message('red; font-size: 99px') });

            expect(mockServerTo.emit.mock.calls[0][1].message.senderNameColor).toBe('name-color-gold');
            expect(mockServerTo.emit.mock.calls[1][1].message.senderNameColor).toBeNull();
        });

        it('should tell every client when an account is deleted (3.3.1.13)', () => {
            mockServer.emit = jest.fn();

            gateway.handleAccountDeleted('user-1');

            expect(mockServer.emit).toHaveBeenCalledWith(ChatEvents.SenderDeleted, { userId: 'user-1' });
        });
    });

    describe('handleNameColorChanged', () => {
        beforeEach(() => {
            mockServer.emit = jest.fn();
        });

        it("should tell every client the account's new effect, as its profile has it", async () => {
            mockClient.data = { userId: 'user-1' };
            authService.getAccountIdentity.mockResolvedValue({ username: 'alice', avatar: 'a.webp', nameColor: 'name-color-mint' });

            await gateway.handleNameColorChanged(mockClient as Socket);

            expect(authService.getAccountIdentity).toHaveBeenCalledWith('user-1');
            expect(mockServer.emit).toHaveBeenCalledWith(ChatEvents.SenderNameColorChanged, { userId: 'user-1', nameColor: 'name-color-mint' });
        });

        it('should tell nothing for a socket that has not identified', async () => {
            await gateway.handleNameColorChanged(mockClient as Socket);

            expect(authService.getAccountIdentity).not.toHaveBeenCalled();
            expect(mockServer.emit).not.toHaveBeenCalled();
        });

        it('should tell nothing when the profile cannot be read', async () => {
            mockClient.data = { userId: 'user-1' };
            authService.getAccountIdentity.mockRejectedValue(new Error('down'));

            await gateway.handleNameColorChanged(mockClient as Socket);

            expect(mockServer.emit).not.toHaveBeenCalled();
        });
    });

    describe('handleMessage', () => {
        it('should emit ReceiveMessage with the roomId and message to the correct room when the sender is a member', () => {
            const roomId = 'room1';
            const message = { content: 'hello', sender: 'p1', time: new Date().toISOString() };
            const broadcast: ChatBroadcast = { roomId, message };
            (mockClient.rooms as Set<string>).add(roomId);

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).toHaveBeenCalledWith(roomId);
            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
        });

        it('should emit to multiple calls if needed', () => {
            const roomId = 'room2';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast1: ChatBroadcast = { roomId, message: { content: 'msg1', sender: 'p1', time: 't1' } };
            const broadcast2: ChatBroadcast = { roomId, message: { content: 'msg2', sender: 'p2', time: 't2' } };

            gateway.handleMessage(mockClient as Socket, broadcast1);
            gateway.handleMessage(mockClient as Socket, broadcast2);

            expect(mockServer.to).toHaveBeenCalledTimes(2);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(1, ChatEvents.ReceiveMessage, relayed(broadcast1));
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(2, ChatEvents.ReceiveMessage, relayed(broadcast2));
        });

        it('should not relay a message when the sender is not a member of the target room', () => {
            const roomId = 'general';
            const broadcast: ChatBroadcast = { roomId, message: { content: 'spoofed', sender: 'FakeAdmin', time: 't1' } };

            gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).not.toHaveBeenCalled();
            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        describe('in a game channel', () => {
            const roomId = 'game1';
            const broadcast: ChatBroadcast = { roomId, message: { content: 'hi', sender: 'p1', time: 't1' } };

            beforeEach(() => (mockClient.rooms as Set<string>).add(roomId));

            it('should relay a message from one of the game players', () => {
                roomsService.findGameByRoomId.mockReturnValue({ roomId, players: [{ socketId: 'socket123' }] });

                gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
            });

            it('should not relay a message from a socket that only opened the character form', () => {
                roomsService.findGameByRoomId.mockReturnValue({ roomId, players: [{ socketId: 'someoneElse' }] });

                gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServer.to).not.toHaveBeenCalled();
            });

            it('should still relay once the game is over and deleted (stats page)', () => {
                roomsService.findGameByRoomId.mockReturnValue(undefined);

                gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
            });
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

            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
        });
    });

    describe('handleJoinGeneral', () => {
        it('should join the general channel and confirm once the socket is identified', async () => {
            presence.identify.mockResolvedValue(true);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'valid-token' });

            expect(presence.identify).toHaveBeenCalledWith(mockClient, 'valid-token');
            expect(mockClient.join).toHaveBeenCalledWith(GENERAL_CHANNEL_ID);
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
        });

        it('should reject and not join when the socket is refused', async () => {
            presence.identify.mockResolvedValue(false);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: 'bad-token' });

            expect(mockClient.join).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
            expect(mockClient.emit).not.toHaveBeenCalledWith(ChatEvents.GeneralChannelJoined);
        });

        it('should pass an empty token through to be refused', async () => {
            presence.identify.mockResolvedValue(false);

            await gateway.handleJoinGeneral(mockClient as Socket, { accessToken: '' });

            expect(presence.identify).toHaveBeenCalledWith(mockClient, '');
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.GeneralChannelJoinRejected);
        });
    });
});
