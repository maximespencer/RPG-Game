import { AuthService, SessionContext } from '@app/services/auth/auth.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export const DISCONNECT_GRACE_PERIOD_MS = 5000;
// Must stay well under public.session_ttl() (20 s): four ticks may be missed before a lease held
// by a live client expires underneath it. Change the two together, never one alone.
export const SESSION_HEARTBEAT_INTERVAL_MS = 5000;

// socket.io's defaults (25 s / 20 s) leave a dead peer undetected for up to ~45 s, and the
// gateway renews that client's lease for the whole of it - so how fast a yanked cable or a lost
// machine frees an account is set here, not by the TTL.
export const SOCKET_PING_INTERVAL_MS = 10000;
export const SOCKET_PING_TIMEOUT_MS = 10000;

interface UserPresence {
    authSessionId: string | null;
    socketIds: Set<string>;
}

// Rejected and Revoked both refuse the socket, but they mean different things to the client:
// Rejected is "try again" (bad token, or we could not reach the database), Revoked is "this
// account is someone else's now, sign out". Collapsing them would sign users out over a blip.
const enum IdentifyResult {
    Ok = 'ok',
    Rejected = 'rejected',
    Revoked = 'revoked',
}

@WebSocketGateway({
    cors: { origin: '*' },
    pingInterval: SOCKET_PING_INTERVAL_MS,
    pingTimeout: SOCKET_PING_TIMEOUT_MS,
})
export class ChatboxGateway implements OnGatewayDisconnect, OnModuleDestroy {
    @WebSocketServer()
    server: Server;

    // A user can legitimately hold more than one open socket for the same session (a page
    // reload rejoins the general channel without re-authenticating, and the light client opens a
    // dedicated presence socket next to it), so disconnects are ref-counted per user rather than
    // releasing on the first socket to go away.
    private readonly presenceByUser = new Map<string, UserPresence>();
    private readonly pendingReleases = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly logger = new Logger(ChatboxGateway.name);
    private heartbeat: ReturnType<typeof setInterval> | null = null;

    constructor(private readonly authService: AuthService) {}

    @SubscribeMessage(ChatEvents.SendMessage)
    handleMessage(@ConnectedSocket() client: Socket, @MessageBody() data: ChatBroadcast) {
        if (!client.rooms.has(data.roomId) || !ChatboxGateway.isValidContent(data.message?.content)) {
            return;
        }

        this.server.to(data.roomId).emit(ChatEvents.ReceiveMessage, data);
    }

    @SubscribeMessage(ChatEvents.JoinGeneralChannel)
    async handleJoinGeneral(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        const result = await this.identifySession(client, data?.accessToken);
        if (result !== IdentifyResult.Ok) {
            if (result === IdentifyResult.Revoked) client.emit(ChatEvents.SessionRevoked);
            client.emit(ChatEvents.GeneralChannelJoinRejected);
            return;
        }

        client.join(GENERAL_CHANNEL_ID);
        client.emit(ChatEvents.GeneralChannelJoined);
    }

    // Presence without chat: identifies the socket so its owner's lease is renewed and released
    // with it, but joins no room and grants no messaging. The light client opens a socket purely
    // for this. Acked rather than broadcast so the caller knows registration actually succeeded.
    @SubscribeMessage(ChatEvents.WatchSession)
    async handleWatchSession(@ConnectedSocket() client: Socket, @MessageBody() data: { accessToken: string }) {
        const result = await this.identifySession(client, data?.accessToken);
        if (result === IdentifyResult.Revoked) client.emit(ChatEvents.SessionRevoked);

        return { ok: result === IdentifyResult.Ok };
    }

    // Fires on ANY disconnect - clean close, crash, killed process, lost network - unlike a
    // client-triggered signout, which can only run on a clean close.
    handleDisconnect(client: Socket): void {
        const userId = client.data?.userId as string | undefined;
        if (!userId) return;

        this.unregisterSocketForUser(userId, client.id);
    }

    onModuleDestroy(): void {
        this.stopHeartbeat();
        for (const timer of this.pendingReleases.values()) {
            clearTimeout(timer);
        }
        this.pendingReleases.clear();
        this.presenceByUser.clear();
    }

    private static isValidContent(content: string | undefined): boolean {
        return !!content && content.trim().length > 0 && content.length <= MAX_MESSAGE_LENGTH;
    }

    private async identifySession(client: Socket, accessToken: string): Promise<IdentifyResult> {
        let session: SessionContext;
        try {
            session = await this.authService.verifySession(accessToken);
        } catch {
            return IdentifyResult.Rejected;
        }

        // One socket belongs to one login for its whole life. Re-authenticating it as somebody
        // else would silently transfer it between presence entries and corrupt both ref-counts.
        const knownUserId = client.data?.userId as string | undefined;
        if (knownUserId && knownUserId !== session.userId) return IdentifyResult.Rejected;

        // Without this the heartbeat would still evict an already-evicted client, but only on its
        // next tick - up to 15 s of sitting in the general channel on an account it lost.
        try {
            if (!(await this.authService.isCurrentSession(session.userId, session.authSessionId))) {
                return IdentifyResult.Revoked;
            }
        } catch (error) {
            // Could not find out. Refuse the socket, but do not tell the client to sign out over
            // what may be a database blip; the heartbeat settles it either way.
            this.logger.warn(`Session check failed for ${session.userId}: ${error}`);
            return IdentifyResult.Rejected;
        }

        // The socket can die while all of the above is in flight; registering it then would leave
        // a presence entry no disconnect will ever come to clear.
        if (client.connected === false || client.disconnected === true) return IdentifyResult.Rejected;

        client.data.userId = session.userId;
        this.registerSocketForUser(session, client.id);
        return IdentifyResult.Ok;
    }

    private registerSocketForUser(session: SessionContext, socketId: string): void {
        const pending = this.pendingReleases.get(session.userId);
        if (pending) {
            clearTimeout(pending);
            this.pendingReleases.delete(session.userId);
        }

        const presence = this.presenceByUser.get(session.userId);

        // Same account, different login: the previous client's lease has already been taken over
        // in Postgres (claim_session only succeeds once the old one expired), so its sockets no
        // longer speak for this account and must not keep its presence entry alive.
        if (presence && presence.authSessionId !== session.authSessionId) {
            this.revokeSockets(session.userId, presence);
        }

        const current = this.presenceByUser.get(session.userId) ?? { authSessionId: session.authSessionId, socketIds: new Set<string>() };
        const isFirstSocket = current.socketIds.size === 0;
        current.socketIds.add(socketId);
        this.presenceByUser.set(session.userId, current);
        this.startHeartbeat();

        // Renew straight away rather than waiting for the next tick. Otherwise the lease has to
        // survive claim_session() plus the socket handshake plus a full interval before anything
        // touches it, which eats most of the TTL before the client has even settled.
        if (isFirstSocket) {
            this.authService.touchSessions([session]).catch((error) => {
                // The next tick will retry; the lease still has its full TTL from claim_session().
                this.logger.warn(`Initial session renewal failed for ${session.userId}: ${error}`);
            });
        }
    }

    private unregisterSocketForUser(userId: string, socketId: string): void {
        const presence = this.presenceByUser.get(userId);
        if (!presence) return;

        presence.socketIds.delete(socketId);
        if (presence.socketIds.size > 0) return;

        this.presenceByUser.delete(userId);
        if (this.presenceByUser.size === 0) this.stopHeartbeat();

        const { authSessionId } = presence;
        this.pendingReleases.set(
            userId,
            setTimeout(() => {
                this.pendingReleases.delete(userId);
                this.authService.releaseSessionForUser(userId, authSessionId).catch((error) => {
                    // The lease expires by itself within the TTL, so a failure here delays the
                    // account being freed - it cannot leave it held forever.
                    this.logger.warn(`Deferred session release failed for ${userId}: ${error}`);
                });
            }, DISCONNECT_GRACE_PERIOD_MS),
        );
    }

    // The clients hold no heartbeat timer of their own: their socket is their liveness, and this
    // is what turns it into a lease renewal. Killing this server therefore stops every renewal at
    // once and every lease expires on its own - no state here has to survive, and none does.
    private startHeartbeat(): void {
        if (this.heartbeat) return;

        this.heartbeat = setInterval(() => void this.renewSessions(), SESSION_HEARTBEAT_INTERVAL_MS);
        this.heartbeat.unref?.();
    }

    private stopHeartbeat(): void {
        if (!this.heartbeat) return;

        clearInterval(this.heartbeat);
        this.heartbeat = null;
    }

    private async renewSessions(): Promise<void> {
        const sessions = [...this.presenceByUser].map(([userId, { authSessionId }]) => ({ userId, authSessionId }));
        if (sessions.length === 0) return;

        let refused: string[];
        try {
            refused = await this.authService.touchSessions(sessions);
        } catch (error) {
            // A database blip must not evict everyone: the leases still have most of their TTL
            // left, and the next tick renews them.
            this.logger.warn(`Session heartbeat failed: ${error}`);
            return;
        }

        for (const userId of refused) {
            const presence = this.presenceByUser.get(userId);
            if (presence) this.revokeSockets(userId, presence);
        }
    }

    // Deleting the entry first is what keeps the forced disconnect below from scheduling a
    // release: handleDisconnect finds no presence for the user and returns. Releasing here would
    // be wrong anyway - the lease belongs to whoever took the account over.
    private revokeSockets(userId: string, presence: UserPresence): void {
        this.presenceByUser.delete(userId);
        if (this.presenceByUser.size === 0) this.stopHeartbeat();

        const pending = this.pendingReleases.get(userId);
        if (pending) {
            clearTimeout(pending);
            this.pendingReleases.delete(userId);
        }

        for (const socketId of presence.socketIds) {
            const socket = this.server?.sockets?.sockets?.get(socketId);
            if (!socket) continue;

            socket.emit(ChatEvents.SessionRevoked);
            socket.disconnect(true);
        }
    }
}
