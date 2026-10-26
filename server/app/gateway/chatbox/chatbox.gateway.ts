import { AuthEvents } from '@app/constants/auth-events';
import { AuthService } from '@app/services/auth/auth.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { NAME_COLOR_ITEM_IDS } from '@common/constants/boutique.const';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// Message relay only. Who a socket belongs to, and keeping that login's lease alive, is
// SessionPresenceService's job; joining the general channel just requires it to vouch for the socket.
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatboxGateway {
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly presence: SessionPresenceService,
        private readonly roomsService: RoomsService,
        private readonly authService: AuthService,
    ) {}

    @SubscribeMessage(ChatEvents.SendMessage)
    handleMessage(@ConnectedSocket() client: Socket, @MessageBody() data: ChatBroadcast) {
        if (!this.canPostIn(client, data?.roomId) || !ChatboxGateway.isValidContent(data.message?.content)) {
            return;
        }

        const { sender, content, time, senderAvatar, senderNameColor } = data.message;
        const message = {
            sender,
            content,
            time,
            senderId: client.data?.userId,
            senderAvatar: typeof senderAvatar === 'string' ? senderAvatar : null,
            // Sent by the client like the sender's name and avatar: only a color the boutique sells is relayed.
            senderNameColor: NAME_COLOR_ITEM_IDS.includes(senderNameColor) ? senderNameColor : null,
        };
        this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, { roomId: data.roomId, message });
    }

    // Messages only live in each client's history, so every connected client is told to rename the
    // deleted account's messages to "[supprimé]" (3.3.1.13).
    @OnEvent(AuthEvents.AccountDeleted)
    handleAccountDeleted(userId: string) {
        this.server.emit(ChatEvents.SenderDeleted, { userId });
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
        client.emit(ChatEvents.GeneralChannelJoined);
    }

    // A game's channel is also joined by sockets that only opened its character form: being in the
    // channel is not enough to talk there, the socket must be one of the game's players. A finished
    // game is already deleted while its players chat on the stats page, so the channel alone decides then.
    private canPostIn(client: Socket, roomId: string | undefined): boolean {
        if (!roomId || !client.rooms.has(roomId)) return false;
        if (roomId === GENERAL_CHANNEL_ID) return true;
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return true;
        return game.players.some((player) => player.socketId === client.id);
    }

    private static isValidContent(content: string | undefined): boolean {
        return !!content && content.trim().length > 0 && content.length <= MAX_MESSAGE_LENGTH;
    }
}
