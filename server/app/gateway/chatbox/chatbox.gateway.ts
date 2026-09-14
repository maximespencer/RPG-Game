import { AuthService } from '@app/services/auth/auth.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import {
    ConnectedSocket,
    MessageBody,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export const DISCONNECT_GRACE_PERIOD_MS = 5000;

@WebSocketGateway({
    cors: { origin: '*' },
})
export class ChatboxGateway implements OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    // A user can legitimately hold more than one open socket for the same session (a page
    // reload rejoins the general channel without re-authenticating), so disconnects are
    // ref-counted per user rather than releasing on the first socket to go away.
    private readonly socketsByUser = new Map<string, Set<string>>();
    private readonly pendingReleases = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(private readonly authService: AuthService) {}

    @SubscribeMessage(ChatEvents.SendMessage)
    handleMessage(@ConnectedSocket() client: Socket, @MessageBody() data: ChatBroadcast) {
        if (!client.rooms.has(data.roomId) || !ChatboxGateway.isValidContent(data.message?.content)) {
            return;
        }

        this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, data);
    }

    private static isValidContent(content: string | undefined): boolean {
        return !!content && content.trim().length > 0 && content.length <= MAX_MESSAGE_LENGTH;
    }

    @SubscribeMessage(ChatEvents.JoinGeneralChannel)
    async handleJoinGeneral(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        let userId: string;
        try {
            userId = await this.authService.verifyAccessToken(data?.accessToken);
        } catch {
            client.emit(ChatEvents.GeneralChannelJoinRejected);
            return;
        }

        client.data.userId = userId;
        this.registerSocketForUser(userId, client.id);

        client.join(GENERAL_CHANNEL_ID);
        client.emit(ChatEvents.GeneralChannelJoined);
    }

    // Fires on ANY disconnect - clean close, crash, killed process, lost network - unlike a
    // client-triggered signout, which can only run on a clean close. This is what actually
    // guarantees is_online eventually gets released no matter how the client goes away.
    handleDisconnect(client: Socket): void {
        const userId = client.data?.userId as string | undefined;
        if (!userId) return;

        this.unregisterSocketForUser(userId, client.id);
    }

    private registerSocketForUser(userId: string, socketId: string): void {
        const pending = this.pendingReleases.get(userId);
        if (pending) {
            clearTimeout(pending);
            this.pendingReleases.delete(userId);
        }

        const sockets = this.socketsByUser.get(userId) ?? new Set<string>();
        sockets.add(socketId);
        this.socketsByUser.set(userId, sockets);
    }

    private unregisterSocketForUser(userId: string, socketId: string): void {
        const sockets = this.socketsByUser.get(userId);
        if (!sockets) return;

        sockets.delete(socketId);
        if (sockets.size > 0) return;

        this.socketsByUser.delete(userId);
        this.pendingReleases.set(
            userId,
            setTimeout(() => {
                this.pendingReleases.delete(userId);
                void this.authService.releaseSessionForUser(userId);
            }, DISCONNECT_GRACE_PERIOD_MS),
        );
    }
}
