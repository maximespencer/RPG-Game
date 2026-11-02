import { BlocksService } from '@app/services/blocks/blocks.service';
import { AuthService } from '@app/services/auth/auth.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { ChatHistoryRepository } from '@app/services/chat-history/chat-history.repository';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ChatboxGateway } from './chatbox.gateway';

// What the server relays: the client's message, plus who sent it as the server knows it.
const relayed = (broadcast: ChatBroadcast, senderId: string = 'user-1') => ({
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
    let history: {
        save: jest.Mock; getPage: jest.Mock; anonymizeSender: jest.Mock; deleteGameChannel: jest.Mock;
        memberUserChannelIds: jest.Mock; listUserChannels: jest.Mock; createUserChannel: jest.Mock;
        joinUserChannel: jest.Mock; leaveUserChannel: jest.Mock; deleteUserChannel: jest.Mock;
        getChatIdentity: jest.Mock;
    };
    let authService: { getAccountIdentity: jest.Mock };
    let mockClient: Partial<Socket>;
    let mockServer: Partial<Server>;
    let mockServerTo: { emit: jest.Mock };
    let socketLifecycleCallbacks: Map<string, () => void>;

    beforeEach(async () => {
        mockServerTo = { emit: jest.fn() };
        mockServer = {
            to: jest.fn().mockReturnValue(mockServerTo),
            emit: jest.fn(),
            in: jest.fn().mockReturnValue({ socketsLeave: jest.fn(), fetchSockets: jest.fn().mockResolvedValue([]) }),
        };
        socketLifecycleCallbacks = new Map();
        mockClient = {
            id: 'socket123',
            join: jest.fn(),
            leave: jest.fn(),
            emit: jest.fn(),
            once: jest.fn((event: string, callback: () => void) => {
                socketLifecycleCallbacks.set(event, callback);
                return mockClient as Socket;
            }) as unknown as Socket['once'],
            rooms: new Set<string>(),
            data: { userId: 'user-1' },
        };
        presence = { identify: jest.fn() };
        roomsService = { findGameByRoomId: jest.fn() };
        history = {
            save: jest.fn((_roomId, senderId, message) => Promise.resolve({ ...message, senderId })),
            getPage: jest.fn(),
            anonymizeSender: jest.fn().mockResolvedValue(undefined),
            deleteGameChannel: jest.fn().mockResolvedValue(undefined),
            memberUserChannelIds: jest.fn().mockResolvedValue([]),
            listUserChannels: jest.fn().mockResolvedValue([]),
            createUserChannel: jest.fn(),
            joinUserChannel: jest.fn(),
            leaveUserChannel: jest.fn(),
            deleteUserChannel: jest.fn(),
            getChatIdentity: jest.fn(),
        };
        authService = { getAccountIdentity: jest.fn() };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ChatboxGateway,
                { provide: SessionPresenceService, useValue: presence },
                { provide: RoomsService, useValue: roomsService },
                { provide: ChatHistoryRepository, useValue: history },
                { provide: AuthService, useValue: authService },
                { provide: BlocksService, useValue: { hiddenMessagePeers: jest.fn().mockResolvedValue(new Set()) } },
            ],
        }).compile();

        gateway = module.get(ChatboxGateway);
        gateway.server = mockServer as Server;
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('sender identity', () => {
        it('should stamp the socket account as senderId, overwriting whatever the client sent', async () => {
            mockClient.data = { userId: 'user-1' };
            (mockClient.rooms as Set<string>).add('room1');
            const broadcast: ChatBroadcast = {
                roomId: 'room1',
                message: { content: 'hi', sender: 'alice', time: 't', senderId: 'someone-else', senderAvatar: 'profile2.webp' },
            };

            await gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, {
                roomId: 'room1',
                message: { content: 'hi', sender: 'alice', time: 't', senderId: 'user-1', senderAvatar: 'profile2.webp', senderNameColor: null },
            });
        });

        it('should drop an avatar that is not a string', async () => {
            (mockClient.rooms as Set<string>).add('room1');
            const message = { content: 'hi', sender: 'alice', time: 't', senderAvatar: { src: 'x' } } as unknown as ChatBroadcast['message'];

            await gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message });

            expect(mockServerTo.emit.mock.calls[0][1].message.senderAvatar).toBeNull();
        });

        it('should relay a username color the boutique sells, and drop any other', async () => {
            (mockClient.rooms as Set<string>).add('room1');
            const message = (senderNameColor: string) => ({ content: 'hi', sender: 'alice', time: 't', senderNameColor });

            await gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message: message('name-color-gold') });
            await gateway.handleMessage(mockClient as Socket, { roomId: 'room1', message: message('red; font-size: 99px') });

            expect(mockServerTo.emit.mock.calls[0][1].message.senderNameColor).toBe('name-color-gold');
            expect(mockServerTo.emit.mock.calls[1][1].message.senderNameColor).toBeNull();
        });

        it('should tell every client when an account is deleted (3.3.1.13)', async () => {
            mockServer.emit = jest.fn();

            await gateway.handleAccountDeleted('user-1');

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
            mockClient.data = {};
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
        it('should emit ReceiveMessage with the roomId and message to the correct room when the sender is a member', async () => {
            const roomId = 'room1';
            const message = { content: 'hello', sender: 'p1', time: new Date().toISOString() };
            const broadcast: ChatBroadcast = { roomId, message };
            (mockClient.rooms as Set<string>).add(roomId);

            await gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).toHaveBeenCalledWith(roomId);
            expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
        });

        it('should emit to multiple calls if needed', async () => {
            const roomId = 'room2';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast1: ChatBroadcast = { roomId, message: { content: 'msg1', sender: 'p1', time: 't1' } };
            const broadcast2: ChatBroadcast = { roomId, message: { content: 'msg2', sender: 'p2', time: 't2' } };

            await gateway.handleMessage(mockClient as Socket, broadcast1);
            await gateway.handleMessage(mockClient as Socket, broadcast2);

            expect(mockServer.to).toHaveBeenCalledTimes(2);
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(1, ChatEvents.ReceiveMessage, relayed(broadcast1));
            expect(mockServerTo.emit).toHaveBeenNthCalledWith(2, ChatEvents.ReceiveMessage, relayed(broadcast2));
        });

        it('should not relay a message when the sender is not a member of the target room', async () => {
            const roomId = 'general';
            const broadcast: ChatBroadcast = { roomId, message: { content: 'spoofed', sender: 'FakeAdmin', time: 't1' } };

            await gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServer.to).not.toHaveBeenCalled();
            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        describe('in a game channel', () => {
            const roomId = 'game1';
            const broadcast: ChatBroadcast = { roomId, message: { content: 'hi', sender: 'p1', time: 't1' } };

            beforeEach(() => (mockClient.rooms as Set<string>).add(roomId));

            it('should relay a message from one of the game players', async () => {
                roomsService.findGameByRoomId.mockReturnValue({ roomId, players: [{ socketId: 'socket123' }] });

                await gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
            });

            it('should not relay a message from a socket that only opened the character form', async () => {
                roomsService.findGameByRoomId.mockReturnValue({ roomId, players: [{ socketId: 'someoneElse' }] });

                await gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServer.to).not.toHaveBeenCalled();
            });

            it('should still relay once the game is over and deleted (stats page)', async () => {
                roomsService.findGameByRoomId.mockReturnValue(undefined);

                await gateway.handleMessage(mockClient as Socket, broadcast);

                expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, relayed(broadcast));
            });
        });

        it('should not relay an empty or whitespace-only message', async () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = { roomId, message: { content: '   ', sender: 'p1', time: 't1' } };

            await gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        it('should not relay a message longer than the maximum allowed length', async () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = {
                roomId,
                message: { content: 'x'.repeat(MAX_MESSAGE_LENGTH + 1), sender: 'p1', time: 't1' },
            };

            await gateway.handleMessage(mockClient as Socket, broadcast);

            expect(mockServerTo.emit).not.toHaveBeenCalled();
        });

        it('should relay a message exactly at the maximum allowed length', async () => {
            const roomId = 'room1';
            (mockClient.rooms as Set<string>).add(roomId);
            const broadcast: ChatBroadcast = {
                roomId,
                message: { content: 'x'.repeat(MAX_MESSAGE_LENGTH), sender: 'p1', time: 't1' },
            };

            await gateway.handleMessage(mockClient as Socket, broadcast);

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

    describe('history', () => {
        it('returns a persisted page only to a channel member', async () => {
            (mockClient.rooms as Set<string>).add(GENERAL_CHANNEL_ID);
            mockClient.data.userId = 'reader';
            const page = { roomId: GENERAL_CHANNEL_ID, messages: [], isFirstPage: true, hasMore: false };
            history.getPage.mockResolvedValue(page);

            await gateway.handleGetHistory(mockClient as Socket, { roomId: GENERAL_CHANNEL_ID });

            expect(history.getPage).toHaveBeenCalledWith(GENERAL_CHANNEL_ID, undefined, 'reader');
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.HistoryPage, page);
        });

        it('rejects history access from a socket that is not in the channel', async () => {
            await gateway.handleGetHistory(mockClient as Socket, { roomId: 'private-room' });

            expect(history.getPage).not.toHaveBeenCalled();
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.HistoryRejected, { roomId: 'private-room' });
        });

        it('deletes a finished game channel when its last results viewer leaves', async () => {
            const roomId = 'finished-game';
            (mockClient.rooms as Set<string>).add(roomId);
            roomsService.findGameByRoomId.mockReturnValue(undefined);
            (mockServer as unknown as { sockets: Server['sockets'] }).sockets = {
                adapter: { rooms: new Map() },
            } as Server['sockets'];

            await gateway.handleLeaveGameChannel(mockClient as Socket, roomId);

            expect(mockClient.leave).toHaveBeenCalledWith(roomId);
            expect(history.deleteGameChannel).toHaveBeenCalledWith(roomId);
        });

        it('deletes a finished channel when abandonment already removed every socket from the room', async () => {
            const roomId = 'abandoned-game';
            roomsService.findGameByRoomId.mockReturnValue(undefined);
            (mockServer as unknown as { sockets: Server['sockets'] }).sockets = {
                adapter: { rooms: new Map() },
            } as Server['sockets'];

            await gateway.handleLeaveGameChannel(mockClient as Socket, roomId);

            expect(mockClient.leave).not.toHaveBeenCalled();
            expect(history.deleteGameChannel).toHaveBeenCalledWith(roomId);
        });

        it('keeps an active channel when one abandoning player was already removed from the room', async () => {
            const roomId = 'ongoing-game';
            roomsService.findGameByRoomId.mockReturnValue({ roomId });

            await gateway.handleLeaveGameChannel(mockClient as Socket, roomId);

            expect(history.deleteGameChannel).not.toHaveBeenCalled();
        });

        it('keeps the channel while the game still exists', async () => {
            const roomId = 'active-game';
            (mockClient.rooms as Set<string>).add(roomId);
            roomsService.findGameByRoomId.mockReturnValue({ roomId });

            await gateway.handleLeaveGameChannel(mockClient as Socket, roomId);

            expect(history.deleteGameChannel).not.toHaveBeenCalled();
        });

        it('keeps a finished game channel while another results viewer remains', async () => {
            const roomId = 'finished-game';
            (mockClient.rooms as Set<string>).add(roomId);
            roomsService.findGameByRoomId.mockReturnValue(undefined);
            (mockServer as unknown as { sockets: Server['sockets'] }).sockets = {
                adapter: { rooms: new Map([[roomId, new Set(['another-socket'])]]) },
            } as unknown as Server['sockets'];

            await gateway.handleLeaveGameChannel(mockClient as Socket, roomId);

            expect(history.deleteGameChannel).not.toHaveBeenCalled();
        });

        it('deletes the last finished game channel after an unexpected disconnect', async () => {
            const roomId = 'finished-game';
            (mockClient.rooms as Set<string>).add(mockClient.id as string);
            (mockClient.rooms as Set<string>).add(GENERAL_CHANNEL_ID);
            (mockClient.rooms as Set<string>).add(roomId);
            roomsService.findGameByRoomId.mockReturnValue(undefined);
            (mockServer as unknown as { sockets: Server['sockets'] }).sockets = {
                adapter: { rooms: new Map() },
            } as Server['sockets'];

            gateway.handleConnection(mockClient as Socket);
            socketLifecycleCallbacks.get('disconnecting')?.();
            socketLifecycleCallbacks.get('disconnect')?.();
            await Promise.resolve();

            expect(history.deleteGameChannel).toHaveBeenCalledTimes(1);
            expect(history.deleteGameChannel).toHaveBeenCalledWith(roomId);
        });

        it('does not delete an active game after an unexpected disconnect', async () => {
            const roomId = 'active-game';
            (mockClient.rooms as Set<string>).add(roomId);
            roomsService.findGameByRoomId.mockReturnValue({ roomId });
            (mockServer as unknown as { sockets: Server['sockets'] }).sockets = {
                adapter: { rooms: new Map() },
            } as Server['sockets'];

            gateway.handleConnection(mockClient as Socket);
            socketLifecycleCallbacks.get('disconnecting')?.();
            socketLifecycleCallbacks.get('disconnect')?.();
            await Promise.resolve();

            expect(history.deleteGameChannel).not.toHaveBeenCalled();
        });
    });

    describe('user-created channels', () => {
        beforeEach(() => {
            mockClient.data = { userId: 'user-1' };
        });

        it('creates the channel, joins its socket room and publishes the change', async () => {
            const channel = { id: 'user-channel:1', name: 'Amis', createdBy: 'user-1', createdAt: 'now', isMember: true, isOwner: true };
            history.createUserChannel.mockResolvedValue(channel);

            await gateway.handleCreateUserChannel(mockClient as Socket, { name: ' Amis ' });

            expect(history.createUserChannel).toHaveBeenCalledWith('user-1', ' Amis ');
            expect(mockClient.join).toHaveBeenCalledWith(channel.id);
            expect(mockServer.emit).toHaveBeenCalledWith(ChatEvents.UserChannelChanged, channel);
        });

        it('reports a duplicate channel name distinctly', async () => {
            history.createUserChannel.mockRejectedValue(new Error('nameTaken'));

            await gateway.handleCreateUserChannel(mockClient as Socket, { name: 'Amis' });

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.UserChannelRejected, {
                action: 'create', error: 'nameTaken',
            });
        });

        it('lists channels using the requested name filter', async () => {
            history.listUserChannels.mockResolvedValue([]);

            await gateway.handleListUserChannels(mockClient as Socket, { filter: 'amis' });

            expect(history.listUserChannels).toHaveBeenCalledWith('user-1', 'amis');
            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.UserChannels, { channels: [], filter: 'amis' });
        });

        it('refuses deletion when the requester is not the owner', async () => {
            history.deleteUserChannel.mockResolvedValue(false);

            await gateway.handleDeleteUserChannel(mockClient as Socket, 'user-channel:2');

            expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.UserChannelRejected, {
                action: 'delete', error: 'notOwner', channelId: 'user-channel:2',
            });
        });
    });

    it('broadcasts only the authenticated profile identity after a settings change', async () => {
        mockClient.data = { userId: 'user-1' };
        const identity = { userId: 'user-1', username: 'Nouveau', avatar: 'new.png' };
        history.getChatIdentity.mockResolvedValue(identity);

        await gateway.handleProfileIdentityChanged(mockClient as Socket);

        expect(history.getChatIdentity).toHaveBeenCalledWith('user-1');
        expect(mockServer.to).toHaveBeenCalledWith(GENERAL_CHANNEL_ID);
        expect(mockServerTo.emit).toHaveBeenCalledWith(ChatEvents.IdentityUpdated, identity);
    });
    it('suppresses blocked peers while delivering to the sender and unrelated channel members', async () => {
        const hidden = { data: { userId: 'hidden' }, emit: jest.fn() };
        const unrelated = { data: { userId: 'unrelated' }, emit: jest.fn() };
        const sender = { data: { userId: 'user-1' }, emit: jest.fn() };
        (gateway as unknown as { blocks: BlocksService }).blocks.hiddenMessagePeers = jest.fn().mockResolvedValue(new Set(['hidden']));
        (mockServer.in as jest.Mock).mockReturnValue({ fetchSockets: jest.fn().mockResolvedValue([hidden, unrelated, sender]) });
        mockClient.rooms.add(GENERAL_CHANNEL_ID);
        await gateway.handleMessage(mockClient as Socket, { roomId: GENERAL_CHANNEL_ID, message: { sender: 'Alice', content: 'hello', time: 't' } });
        expect(hidden.emit).not.toHaveBeenCalled();
        expect(unrelated.emit).toHaveBeenCalledWith(ChatEvents.ReceiveMessage, expect.objectContaining({ roomId: GENERAL_CHANNEL_ID }));
        expect(sender.emit).toHaveBeenCalledTimes(1);
        expect(mockServerTo.emit).not.toHaveBeenCalled();
    });

    it('rechecks live visibility if a block commits while the peer query is in flight', async () => {
        const hidden = { data: { userId: 'hidden' }, emit: jest.fn() };
        const blocks = (gateway as unknown as { blocks: BlocksService }).blocks;
        blocks.visibilityRevision = 0;
        blocks.hiddenMessagePeers = jest.fn()
            .mockImplementationOnce(async () => { blocks.visibilityRevision++; return new Set(); })
            .mockResolvedValueOnce(new Set(['hidden']));
        (mockServer.in as jest.Mock).mockReturnValue({ fetchSockets: jest.fn().mockResolvedValue([hidden]) });
        mockClient.rooms.add(GENERAL_CHANNEL_ID);
        await gateway.handleMessage(mockClient as Socket, { roomId: GENERAL_CHANNEL_ID, message: { sender: 'Alice', content: 'hello', time: 't' } });
        expect(blocks.hiddenMessagePeers).toHaveBeenCalledTimes(2);
        expect(hidden.emit).not.toHaveBeenCalled();
        expect(mockServerTo.emit).not.toHaveBeenCalled();
    });

    it('echoes the history visibility version so clients can discard stale pages', async () => {
        mockClient.rooms.add(GENERAL_CHANNEL_ID);
        const page = { roomId: GENERAL_CHANNEL_ID, messages: [], isFirstPage: true, hasMore: false };
        history.getPage.mockResolvedValue(page);
        await gateway.handleGetHistory(mockClient as Socket, { roomId: GENERAL_CHANNEL_ID, visibilityVersion: 1 });
        expect(mockClient.emit).toHaveBeenCalledWith(ChatEvents.HistoryPage, { ...page, visibilityVersion: 1 });
    });

});
