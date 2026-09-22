import { AuthService } from '@app/services/auth/auth.service';
import { Logger, OnModuleDestroy } from '@nestjs/common';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export const DISCONNECT_GRACE_PERIOD_MS = 5000;

@WebSocketGateway({
    cors: { origin: '*' },
})
export class ChatboxGateway implements OnGatewayDisconnect, OnModuleDestroy {
    @WebSocketServer()
    server: Server;

    // A user can legitimately hold more than one open socket for the same session (a page
    // reload rejoins the general channel without re-authenticating), so disconnects are
    // ref-counted per user rather than releasing on the first socket to go away.
    private readonly socketsByUser = new Map<string, Set<string>>();
    private readonly pendingReleases = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly logger = new Logger(ChatboxGateway.name);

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
        if (!(await this.identifySession(client, data?.accessToken))) {
            client.emit(ChatEvents.GeneralChannelJoinRejected);
            return;
        }

        client.join(GENERAL_CHANNEL_ID);
        client.emit(ChatEvents.GeneralChannelJoined);
    }

    // Session monitoring does not join a chat room or enable chat messages.
    // Reuse the same user/socket registry so heavy and light clients count together.
    @SubscribeMessage('watchSession')
    async handleWatchSession(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        return { ok: await this.identifySession(client, data?.accessToken) };
    }

    private async identifySession(client: Socket, accessToken: string): Promise<boolean> {
        let userId: string;
        try {
            userId = await this.authService.verifyAccessToken(accessToken);
        } catch {
            return false;
        }

        if (client.connected === false) return false;
        if (client.data.userId && client.data.userId !== userId) {
            return false;
        }
        client.data.userId = userId;
        this.registerSocketForUser(userId, client.id);
        return true;
    }

    // Only registered sockets are tracked. With the current boolean presence schema,
    // an old delayed release can still affect a newer login for the same account.
    handleDisconnect(client: Socket): void {
        const userId = client.data?.userId as string | undefined;
        if (!userId) return;

        this.unregisterSocketForUser(userId, client.id);
    }

    onModuleDestroy(): void {
        this.pendingReleases.forEach((timer) => clearTimeout(timer));
        this.pendingReleases.clear();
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
                void this.authService.releaseSessionForUser(userId).catch(() => {
                    this.logger.warn('Impossible de libérer la présence après déconnexion');
                });
            }, DISCONNECT_GRACE_PERIOD_MS),
        );
    }
}
