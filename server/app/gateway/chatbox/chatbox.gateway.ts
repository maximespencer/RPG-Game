import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// Message relay only. Who a socket belongs to, and keeping that login's lease alive, is
// SessionPresenceService's job; joining the general channel just requires it to vouch for the socket.
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatboxGateway {
    @WebSocketServer()
    server: Server;

    constructor(private readonly presence: SessionPresenceService) {}

    @SubscribeMessage(ChatEvents.SendMessage)
    handleMessage(@ConnectedSocket() client: Socket, @MessageBody() data: ChatBroadcast) {
        if (!client.rooms.has(data.roomId) || !ChatboxGateway.isValidContent(data.message?.content)) {
            return;
        }

        this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, data);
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

    private static isValidContent(content: string | undefined): boolean {
        return !!content && content.trim().length > 0 && content.length <= MAX_MESSAGE_LENGTH;
    }
}
