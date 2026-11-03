import { BlocksService } from '@app/services/blocks/blocks.service';
import { AuthEvents } from '@app/constants/auth-events';
import { AuthService } from '@app/services/auth/auth.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { ChatHistoryRepository } from '@app/services/chat-history/chat-history.repository';
import { NAME_COLOR_ITEM_IDS } from '@common/constants/boutique.const';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { ChatHistoryRequest } from '@common/interfaces/chat-history.interface';
import { UserChatChannelRejected } from '@common/interfaces/user-chat-channel.interface';
import { OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// Message relay only. Who a socket belongs to, and keeping that login's lease alive, is
// SessionPresenceService's job; joining the general channel just requires it to vouch for the socket.
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatboxGateway implements OnGatewayConnection {
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly presence: SessionPresenceService,
        private readonly roomsService: RoomsService,
        private readonly history: ChatHistoryRepository,
        private readonly authService: AuthService,
        private readonly blocks: BlocksService,
    ) {}

    handleConnection(client: Socket): void {
        client.once('disconnecting', () => {
            // Socket.IO clears client.rooms before "disconnect". Capture the channel ids first,
            // then check the adapter after this socket has actually left them.
            const roomIds = [...client.rooms].filter((roomId) => roomId !== client.id && roomId !== GENERAL_CHANNEL_ID);
            // Let the other gateway disconnect handlers update RoomsService first; otherwise their
            // execution order could make this gateway mistake a just-terminated game for an active one.
            client.once('disconnect', () => queueMicrotask(() => void this.deleteEmptyFinishedChannels(roomIds)));
        });
    }

    @SubscribeMessage(ChatEvents.SendMessage)
    async handleMessage(@ConnectedSocket() client: Socket, @MessageBody() data: ChatBroadcast) {
        if (!client.data?.userId || !this.canPostIn(client, data?.roomId) || !ChatboxGateway.isValidContent(data.message?.content)) {
            return;
        }

        const { sender, content, time, senderAvatar, senderNameColor } = data.message;
        const message = await this.history.save(data.roomId, client.data.userId, {
            sender,
            content,
            time,
            senderId: client.data.userId,
            senderAvatar: typeof senderAvatar === 'string' ? senderAvatar : null,
            // The repository reads the durable identity; accepting only known values also protects
            // clients while a profile-color update and its broadcast are crossing in flight.
            senderNameColor: NAME_COLOR_ITEM_IDS.includes(senderNameColor) ? senderNameColor : null,
        });
        const recipients = await this.server.in(data.roomId).fetchSockets();
        let revision: number;
        let hiddenPeers: Set<string>;
        do {
            revision = this.blocks.visibilityRevision;
            hiddenPeers = await this.blocks.hiddenMessagePeers(client.data.userId);
        } while (revision !== this.blocks.visibilityRevision);
        if (hiddenPeers.size === 0) {
            this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, { roomId: data.roomId, message });
            return;
        }
        for (const recipient of recipients) {
            if (recipient.data?.userId && !hiddenPeers.has(recipient.data.userId)) {
                recipient.emit(ChatEvents.ReceiveMessage, { roomId: data.roomId, message });
            }
        }
    }

    @SubscribeMessage(ChatEvents.GetHistory)
    async handleGetHistory(@ConnectedSocket() client: Socket, @MessageBody() data: ChatHistoryRequest) {
        if (!client.data?.userId || !this.canPostIn(client, data?.roomId)) {
            client.emit(ChatEvents.HistoryRejected, { roomId: data?.roomId });
            return;
        }
        try {
            const page = await this.history.getPage(data.roomId, data.beforeId, client.data.userId);
            client.emit(ChatEvents.HistoryPage, {
                ...page,
                ...(Number.isSafeInteger(data.visibilityVersion) ? { visibilityVersion: data.visibilityVersion } : {}),
            });
        } catch {
            client.emit(ChatEvents.HistoryRejected, { roomId: data.roomId });
        }
    }

    @SubscribeMessage(ChatEvents.LeaveGameChannel)
    async handleLeaveGameChannel(@ConnectedSocket() client: Socket, @MessageBody() roomId: string) {
        if (!roomId || roomId === GENERAL_CHANNEL_ID) return;
        // GameGateway may already have removed this socket (or every socket after an abandon).
        // Cleanup must still run; it remains guarded by the game existence and adapter occupancy.
        if (client.rooms.has(roomId)) await client.leave(roomId);

        // An active/waiting game still owns its channel. Once the game is over, the last socket to
        // leave the results page removes the channel and its messages through the database cascade.
        await this.deleteEmptyFinishedChannels([roomId]);
    }

    // Persisted rows are anonymized first; connected clients receive the same change immediately.
    @OnEvent(AuthEvents.AccountDeleted)
    async handleAccountDeleted(userId: string) {
        try {
            await this.history.anonymizeSender(userId);
        } catch {
            // Account deletion must remain successful even if this best-effort cleanup is retried later.
        }
        this.server.emit(ChatEvents.SenderDeleted, { userId });
    }

    @SubscribeMessage(ChatEvents.ProfileIdentityChanged)
    async handleProfileIdentityChanged(@ConnectedSocket() client: Socket) {
        if (!client.data?.userId) return;
        try {
            const identity = await this.history.getChatIdentity(client.data.userId);
            this.server.to(GENERAL_CHANNEL_ID).emit(ChatEvents.IdentityUpdated, identity);
        } catch {
            // The settings save already succeeded; a transient refresh failure must not disconnect chat.
        }
    }

    // The client equips a username effect by writing its profile itself, then asks here for its past
    // messages to be repainted on every client. The effect is read back from the profile, never taken
    // from the client, and only for a socket that identified as that account.
    @SubscribeMessage(ChatEvents.NameColorChanged)
    async handleNameColorChanged(@ConnectedSocket() client: Socket) {
        const userId = client.data?.userId as string | undefined;
        if (!userId) return;
        try {
            const { nameColor } = await this.authService.getAccountIdentity(userId);
            this.server.emit(ChatEvents.SenderNameColorChanged, { userId, nameColor });
        } catch {
            // The profile could not be read: past messages keep their effect until the next change.
        }
    }

    @SubscribeMessage(ChatEvents.JoinGeneralChannel)
    async handleJoinGeneral(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        if (!(await this.presence.identify(client, data?.accessToken))) {
            client.emit(ChatEvents.GeneralChannelJoinRejected);
            return;
        }

        client.join(GENERAL_CHANNEL_ID);
        const channelIds = await this.history.memberUserChannelIds(client.data.userId);
        client.data.userChatChannels = new Set(channelIds);
        await Promise.all(channelIds.map((channelId) => client.join(channelId)));
        client.emit(ChatEvents.GeneralChannelJoined);
    }

    @SubscribeMessage(ChatEvents.ListUserChannels)
    async handleListUserChannels(@ConnectedSocket() client: Socket, @MessageBody() data?: { filter?: string; requestId?: number }) {
        if (!client.data?.userId) return this.rejectUserChannel(client, 'list', 'databaseError');
        try {
            client.emit(ChatEvents.UserChannels, {
                channels: await this.history.listUserChannels(client.data.userId, data?.filter),
                filter: data?.filter?.trim() ?? '',
                ...(Number.isInteger(data?.requestId) ? { requestId: data?.requestId } : {}),
            });
        } catch {
            this.rejectUserChannel(client, 'list', 'databaseError');
        }
    }

    @SubscribeMessage(ChatEvents.CreateUserChannel)
    async handleCreateUserChannel(@ConnectedSocket() client: Socket, @MessageBody() data: { name?: string }) {
        if (!client.data?.userId) return this.rejectUserChannel(client, 'create', 'databaseError');
        try {
            const channel = await this.history.createUserChannel(client.data.userId, data?.name ?? '');
            this.userChannels(client).add(channel.id);
            await client.join(channel.id);
            this.server.emit(ChatEvents.UserChannelChanged, channel);
        } catch (error) {
            const code = error instanceof Error ? error.message : '';
            this.rejectUserChannel(client, 'create', code === 'invalidName' || code === 'nameTaken' ? code : 'databaseError');
        }
    }

    @SubscribeMessage(ChatEvents.JoinUserChannel)
    async handleJoinUserChannel(@ConnectedSocket() client: Socket, @MessageBody() channelId: string) {
        if (!client.data?.userId) return this.rejectUserChannel(client, 'join', 'databaseError', channelId);
        try {
            if (!(await this.history.joinUserChannel(client.data.userId, channelId))) {
                return this.rejectUserChannel(client, 'join', 'channelNotFound', channelId);
            }
            this.userChannels(client).add(channelId);
            await client.join(channelId);
            client.emit(ChatEvents.UserChannelChanged, { channelId, isMember: true });
        } catch {
            this.rejectUserChannel(client, 'join', 'databaseError', channelId);
        }
    }

    @SubscribeMessage(ChatEvents.LeaveUserChannel)
    async handleLeaveUserChannel(@ConnectedSocket() client: Socket, @MessageBody() channelId: string) {
        if (!client.data?.userId) return this.rejectUserChannel(client, 'leave', 'databaseError', channelId);
        try {
            if (!(await this.history.leaveUserChannel(client.data.userId, channelId))) {
                return this.rejectUserChannel(client, 'leave', 'notMember', channelId);
            }
            this.userChannels(client).delete(channelId);
            await client.leave(channelId);
            client.emit(ChatEvents.UserChannelChanged, { channelId, isMember: false });
        } catch {
            this.rejectUserChannel(client, 'leave', 'databaseError', channelId);
        }
    }

    @SubscribeMessage(ChatEvents.DeleteUserChannel)
    async handleDeleteUserChannel(@ConnectedSocket() client: Socket, @MessageBody() channelId: string) {
        if (!client.data?.userId) return this.rejectUserChannel(client, 'delete', 'databaseError', channelId);
        try {
            if (!(await this.history.deleteUserChannel(client.data.userId, channelId))) {
                return this.rejectUserChannel(client, 'delete', 'notOwner', channelId);
            }
            this.server.to(channelId).emit(ChatEvents.UserChannelDeleted, { channelId });
            this.server.in(channelId).socketsLeave(channelId);
            this.server.emit(ChatEvents.UserChannelChanged, { channelId, deleted: true });
        } catch {
            this.rejectUserChannel(client, 'delete', 'databaseError', channelId);
        }
    }

    // A game's channel is also joined by sockets that only opened its character form: being in the
    // channel is not enough to talk there, the socket must be one of the game's players. A finished
    // game is already deleted while its players chat on the stats page, so the channel alone decides then.
    private canPostIn(client: Socket, roomId: string | undefined): boolean {
        if (!roomId || !client.rooms.has(roomId)) return false;
        if (roomId === GENERAL_CHANNEL_ID) return true;
        if (roomId.startsWith('user-channel:')) return this.userChannels(client).has(roomId);
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return true;
        return game.players.some((player) => player.socketId === client.id);
    }

    private userChannels(client: Socket): Set<string> {
        if (!(client.data.userChatChannels instanceof Set)) client.data.userChatChannels = new Set<string>();
        return client.data.userChatChannels as Set<string>;
    }

    private rejectUserChannel(
        client: Socket,
        action: UserChatChannelRejected['action'],
        error: UserChatChannelRejected['error'],
        channelId?: string,
    ): void {
        client.emit(ChatEvents.UserChannelRejected, { action, error, ...(channelId ? { channelId } : {}) });
    }

    private async deleteEmptyFinishedChannels(roomIds: string[]): Promise<void> {
        await Promise.all(roomIds.map(async (roomId) => {
            if (this.roomsService.findGameByRoomId(roomId)) return;
            if ((this.server.sockets.adapter.rooms.get(roomId)?.size ?? 0) > 0) return;
            try {
                await this.history.deleteGameChannel(roomId);
            } catch {
                // A database cleanup failure must not create an unhandled rejection on disconnect.
            }
        }));
    }

    private static isValidContent(content: string | undefined): boolean {
        return !!content && content.trim().length > 0 && content.length <= MAX_MESSAGE_LENGTH;
    }
}
