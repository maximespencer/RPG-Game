import { Injectable } from '@angular/core';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { Session } from '@supabase/supabase-js';
import { Observable, Subject, Subscription } from 'rxjs';

// Same budget as the light client's SocketSessionPresence: past this, the server is treated as
// unreachable and the login is refused rather than left hanging.
export const SESSION_WATCH_TIMEOUT_MS = 10000;

// The lease is renewed by the gateway, never by this client, and only for sockets it has identified.
// This service is what makes the socket speak for the session: watchSession at login and on startup,
// and again after every automatic reconnection, which arrives on a brand-new server-side socket the
// gateway knows nothing about. Chat membership is a separate concern (joinGeneralChannel).
@Injectable({
  providedIn: 'root',
})
export class SessionPresenceService {
  // Fires after a reconnection was re-registered, so room memberships lost with the old socket can
  // be rejoined.
  readonly reconnected$: Observable<void>;
  // Fires with the message to show once the session is over and the user must sign out.
  readonly ended$: Observable<AuthMessages>;

  private readonly reconnectedSubject = new Subject<void>();
  private readonly endedSubject = new Subject<AuthMessages>();
  private socketEvents?: Subscription;
  private watchedUserId: string | null = null;
  private generation = 0;
  private rewatching = false;

  constructor(
    private readonly socketClientService: SocketClientService,
    private readonly supabaseService: SupabaseService,
  ) {
    this.reconnected$ = this.reconnectedSubject.asObservable();
    this.ended$ = this.endedSubject.asObservable();
  }

  // Resolves once the server has confirmed it is renewing this login's lease; rejects when it cannot
  // (unreachable, token refused, lease no longer ours). Callers must not let the user in on a
  // rejection: without the server nothing renews the lease, and it expires under them within its TTL.
  async start(session: Session): Promise<void> {
    if (this.watchedUserId === session.user.id) return;

    this.stop();
    const generation = this.generation;
    // Listen before the first emit, so a disconnect in the middle of registration is not missed.
    this.listenToSocket(generation);

    try {
      await this.watch(session.access_token);
    } catch (error) {
      if (generation === this.generation) {
        this.stop();
        // A late acknowledgement must not register this socket for a login the caller gave up on.
        this.socketClientService.disconnect();
      }
      throw error;
    }

    if (generation !== this.generation) throw new Error(AuthMessages.ServerUnreachable);
    this.watchedUserId = session.user.id;
  }

  // Sign-out: nothing may speak for the ended login any more, including the socket itself.
  close(): void {
    this.stop();
    this.socketClientService.disconnect();
  }

  stop(): void {
    this.generation++;
    this.watchedUserId = null;
    this.rewatching = false;
    this.socketEvents?.unsubscribe();
    this.socketEvents = undefined;
  }

  private listenToSocket(generation: number): void {
    let lost = false;
    this.socketEvents = new Subscription();
    this.socketEvents.add(
      this.socketClientService.onObservable<void>('disconnect').subscribe(() => {
        lost = true;
      }),
    );
    this.socketEvents.add(
      this.socketClientService.onObservable<void>('connect').subscribe(() => {
        if (!lost) return;
        lost = false;
        void this.rewatch(generation);
      }),
    );
    this.socketEvents.add(
      this.socketClientService.onObservable<void>(ChatEvents.SessionRevoked).subscribe(() => {
        if (generation !== this.generation || !this.watchedUserId) return;
        // Only sent when another login of this account holds the lease, outage or not.
        this.end(AuthMessages.SessionRevoked);
      }),
    );
    this.socketEvents.add(
      this.socketClientService.onObservable<void>(ChatEvents.SessionExpired).subscribe(() => {
        if (generation !== this.generation || !this.watchedUserId) return;
        // Expired while re-registering means the lease lapsed during the outage.
        this.end(this.rewatching ? AuthMessages.ConnectionLost : AuthMessages.SessionExpired);
      }),
    );
  }

  private async rewatch(generation: number): Promise<void> {
    if (generation !== this.generation || !this.watchedUserId) return;
    this.rewatching = true;

    try {
      // The token may have been refreshed while disconnected; the stored one is the current one.
      const session = await this.supabaseService.getSession();
      if (generation !== this.generation) return;
      if (session?.user.id !== this.watchedUserId) throw new Error(AuthMessages.ConnectionLost);

      await this.watch(session.access_token);
    } catch {
      if (generation === this.generation) this.end(AuthMessages.ConnectionLost);
      return;
    } finally {
      if (generation === this.generation) this.rewatching = false;
    }

    if (generation === this.generation) this.reconnectedSubject.next();
  }

  private async watch(accessToken: string): Promise<void> {
    let response: { ok?: boolean } | undefined;
    try {
      response = await this.socketClientService.emitWithAck<{ ok?: boolean }>(ChatEvents.WatchSession, { accessToken }, SESSION_WATCH_TIMEOUT_MS);
    } catch {
      throw new Error(AuthMessages.ServerUnreachable);
    }
    // Answered, but refused: the token is no longer valid or the lease is no longer this login's.
    if (response?.ok !== true) throw new Error(AuthMessages.SessionNotConfirmed);
  }

  private end(message: AuthMessages): void {
    this.stop();
    this.endedSubject.next(message);
  }
}
