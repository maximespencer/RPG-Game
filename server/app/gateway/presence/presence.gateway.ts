import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { Socket } from 'socket.io';

// How fast a dead peer is noticed - and so how long its lease outlives it - is set once for the
// shared server in PresenceIoAdapter, not here: options on this decorator would be ignored.
@WebSocketGateway({ cors: { origin: '*' } })
export class PresenceGateway implements OnGatewayDisconnect {
    constructor(private readonly presence: SessionPresenceService) {}

    // Presence without chat: identifies the socket so its owner's lease is renewed and released
    // with it, but joins no room and grants no messaging. The light client opens a socket purely
    // for this. Acked rather than broadcast so the caller knows registration actually succeeded.
    @SubscribeMessage(ChatEvents.WatchSession)
    async handleWatchSession(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        return { ok: await this.presence.identify(client, data?.accessToken) };
    }

    // Every gateway shares one socket.io server, so this fires for every socket, whichever
    // gateway's event identified it.
    handleDisconnect(client: Socket): void {
        this.presence.forget(client);
    }
}
