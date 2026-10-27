import { AuthService, SessionContext, SessionStatus } from '@app/services/auth/auth.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Socket } from 'socket.io';

export const DISCONNECT_GRACE_PERIOD_MS = 5000;
export const SESSION_PRESENCE_CHANGED_EVENT = 'sessionPresence.changed';
// Must stay well under public.session_ttl() (8 s): four ticks may be missed before a lease held
// by a live client expires underneath it. Change the two together, never one alone.
export const SESSION_HEARTBEAT_INTERVAL_MS = 2000;

interface UserPresence {
    authSessionId: string | null;
    sockets: Map<string, Socket>;
}
const enum IdentifyResult {
    Ok = 'ok',
    Rejected = 'rejected',
    Revoked = 'revoked',
    Expired = 'expired',
}

@Injectable()
export class SessionPresenceService implements OnModuleDestroy {
    private readonly presenceByUser = new Map<string, UserPresence>();
    private readonly pendingReleases = new Map<string, ReturnType<typeof setTimeout>>();
    // Logins whose last socket is gone but whose release has not run yet. Their lease keeps being
    // renewed meanwhile, so a reconnection inside the grace period never finds it lapsed.
    private readonly gracefulSessions = new Map<string, string | null>();
    private readonly logger = new Logger(SessionPresenceService.name);
    private heartbeat: ReturnType<typeof setInterval> | null = null;

    constructor(
        private readonly authService: AuthService,
        private readonly eventEmitter: EventEmitter2,
    ) {}

    emitToUser<T>(userId: string, event: string, payload: T): void {
        const presence = this.presenceByUser.get(userId);
        for (const socket of presence?.sockets.values() ?? []) {
            try {
                socket.emit(event, payload);
            } catch (error) {
                // Persistence has already committed by the time account notifications are sent.
                // One broken socket must not fail the command or prevent the user's other sockets
                // from receiving their invalidation event.
                this.logger.warn(`Socket notification failed for ${userId}/${socket.id}: ${error}`);
            }
        }
    }

    async identify(client: Socket, accessToken: string): Promise<boolean> {
        const result = await this.identifySession(client, accessToken);
        if (result === IdentifyResult.Revoked) client.emit(ChatEvents.SessionRevoked);
        if (result === IdentifyResult.Expired) client.emit(ChatEvents.SessionExpired);

        return result === IdentifyResult.Ok;
    }

    // Must see ANY disconnect - clean close, crash, killed process, lost network - unlike a
    // client-triggered signout, which can only run on a clean close.
    forget(client: Socket): void {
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
        this.gracefulSessions.clear();
        this.presenceByUser.clear();
    }

    private async identifySession(client: Socket, accessToken: string): Promise<IdentifyResult> {
        let session: SessionContext;
        try {
            session = await this.authService.verifySession(accessToken);
        } catch {
            return IdentifyResult.Rejected;
        }

        const knownUserId = client.data?.userId as string | undefined;
        if (knownUserId && knownUserId !== session.userId) return IdentifyResult.Rejected;

        try {
            const status = await this.authService.sessionStatus(session.userId, session.authSessionId);
            if (status === SessionStatus.Superseded) return IdentifyResult.Revoked;
            if (status === SessionStatus.Expired) return IdentifyResult.Expired;
        } catch (error) {
            this.logger.warn(`Session check failed for ${session.userId}: ${error}`);
            return IdentifyResult.Rejected;
        }

        if (client.connected === false || client.disconnected === true) return IdentifyResult.Rejected;

        client.data.userId = session.userId;
        this.registerSocketForUser(session, client);
        return IdentifyResult.Ok;
    }

    private registerSocketForUser(session: SessionContext, client: Socket): void {
        const pending = this.pendingReleases.get(session.userId);
        if (pending) {
            clearTimeout(pending);
            this.pendingReleases.delete(session.userId);
        }
        this.gracefulSessions.delete(session.userId);

        const presence = this.presenceByUser.get(session.userId);

        if (presence && presence.authSessionId !== session.authSessionId) {
            this.revokeSockets(session.userId, presence, ChatEvents.SessionRevoked);
        }

        const current = this.presenceByUser.get(session.userId) ?? { authSessionId: session.authSessionId, sockets: new Map<string, Socket>() };
        const isFirstSocket = current.sockets.size === 0;
        current.sockets.set(client.id, client);
        this.presenceByUser.set(session.userId, current);
        this.startHeartbeat();

        if (isFirstSocket) {
            this.authService
                .touchSessions([session])
                .then((refused) => {
                    if (!refused.includes(session.userId)) {
                        this.eventEmitter.emit(SESSION_PRESENCE_CHANGED_EVENT, session.userId);
                    }
                })
                .catch((error) => {
                    // The next tick will retry; the lease still has its full TTL from claim_session().
                    this.logger.warn(`Initial session renewal failed for ${session.userId}: ${error}`);
                });
        }
    }

    private unregisterSocketForUser(userId: string, socketId: string): void {
        const presence = this.presenceByUser.get(userId);
        if (!presence) return;

        presence.sockets.delete(socketId);
        if (presence.sockets.size > 0) return;

        this.presenceByUser.delete(userId);

        const { authSessionId } = presence;
        this.gracefulSessions.set(userId, authSessionId);
        this.pendingReleases.set(
            userId,
            setTimeout(() => {
                this.pendingReleases.delete(userId);
                this.gracefulSessions.delete(userId);
                this.stopHeartbeatIfIdle();
                this.authService
                    .releaseSessionForUser(userId, authSessionId)
                    .then(() => this.eventEmitter.emit(SESSION_PRESENCE_CHANGED_EVENT, userId))
                    .catch((error) => {
                        this.logger.warn(`Deferred session release failed for ${userId}: ${error}`);
                    });
            }, DISCONNECT_GRACE_PERIOD_MS),
        );
    }

    private startHeartbeat(): void {
        if (this.heartbeat) return;

        this.heartbeat = setInterval(() => void this.renewSessions(), SESSION_HEARTBEAT_INTERVAL_MS);
        this.heartbeat.unref?.();
    }

    private stopHeartbeatIfIdle(): void {
        if (this.presenceByUser.size === 0 && this.gracefulSessions.size === 0) this.stopHeartbeat();
    }

    private stopHeartbeat(): void {
        if (!this.heartbeat) return;

        clearInterval(this.heartbeat);
        this.heartbeat = null;
    }

    private async renewSessions(): Promise<void> {
        const sessions: SessionContext[] = [
            ...[...this.presenceByUser].map(([userId, { authSessionId }]) => ({ userId, authSessionId })),
            ...[...this.gracefulSessions].map(([userId, authSessionId]) => ({ userId, authSessionId })),
        ];
        if (sessions.length === 0) return;

        let refused: string[];
        try {
            refused = await this.authService.touchSessions(sessions);
        } catch (error) {
            this.logger.warn(`Session heartbeat failed: ${error}`);
            return;
        }

        // A lapsed lease in the grace period has no socket left to tell; its release still runs.
        for (const userId of refused) this.gracefulSessions.delete(userId);
        this.stopHeartbeatIfIdle();

        await Promise.all(
            sessions
                .filter(({ userId }) => refused.includes(userId) && this.presenceByUser.has(userId))
                .map(async (session) => this.revokeRefused(session)),
        );
    }

    private async revokeRefused({ userId, authSessionId }: SessionContext): Promise<void> {
        let event = ChatEvents.SessionExpired;
        try {
            if ((await this.authService.sessionStatus(userId, authSessionId)) === SessionStatus.Superseded) event = ChatEvents.SessionRevoked;
        } catch (error) {
            // The lease is gone either way; without proof of a takeover, do not claim one.
            this.logger.warn(`Session status check failed for ${userId}: ${error}`);
        }

        // The account may have been re-identified by another login while the status was asked.
        const presence = this.presenceByUser.get(userId);
        if (presence?.authSessionId === authSessionId) this.revokeSockets(userId, presence, event);
    }

    private revokeSockets(userId: string, presence: UserPresence, event: ChatEvents): void {
        this.presenceByUser.delete(userId);
        this.stopHeartbeatIfIdle();

        const pending = this.pendingReleases.get(userId);
        if (pending) {
            clearTimeout(pending);
            this.pendingReleases.delete(userId);
        }

        for (const socket of presence.sockets.values()) {
            socket.emit(event);
            socket.disconnect(true);
        }
    }
}
