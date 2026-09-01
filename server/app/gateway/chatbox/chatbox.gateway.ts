import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
    cors: { origin: '*' },
})
export class ChatboxGateway {
    @WebSocketServer()
    server: Server;

    @SubscribeMessage(ChatEvents.SendMessage)
    handleMessage(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { roomId: string; message: ChatMessage }
    ) {
        this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, data.message);
    }
}