import { TestBed } from '@angular/core/testing';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { Session } from '@supabase/supabase-js';
import { Observable, Subject } from 'rxjs';
import { SESSION_WATCH_TIMEOUT_MS, SessionPresenceService } from './session-presence.service';

const PENDING_TICKS = 5;

describe('SessionPresenceService', () => {
  let service: SessionPresenceService;
  let socketClientSpy: jasmine.SpyObj<SocketClientService>;
  let supabaseSpy: jasmine.SpyObj<SupabaseService>;
  let socketEvents: Map<string, Subject<void>>;

  // eslint-disable-next-line @typescript-eslint/naming-convention -- access_token is the Supabase Session field name
  const session = { access_token: 'token-abc', user: { id: 'user-1' } } as unknown as Session;
  // eslint-disable-next-line @typescript-eslint/naming-convention -- access_token is the Supabase Session field name
  const refreshedSession = { access_token: 'token-new', user: { id: 'user-1' } } as unknown as Session;

  const fire = (event: string) => socketEvents.get(event)?.next();
  // The gateway emits sessionRevoked or sessionExpired before acknowledging the refusal.
  const refuseAfter =
    (event: ChatEvents) =>
    async <R>(): Promise<R> => {
      fire(event);
      return { ok: false } as R;
    };
  const refuseAfterRevocation = refuseAfter(ChatEvents.SessionRevoked);
  const flush = async () => {
    for (let i = 0; i < PENDING_TICKS; i++) await Promise.resolve();
  };

  beforeEach(() => {
    socketEvents = new Map();
    socketClientSpy = jasmine.createSpyObj('SocketClientService', ['emitWithAck', 'onObservable', 'disconnect']);
    socketClientSpy.onObservable.and.callFake(<T>(event: string): Observable<T> => {
      const subject = socketEvents.get(event) ?? new Subject<void>();
      socketEvents.set(event, subject);
      return subject.asObservable() as unknown as Observable<T>;
    });
    socketClientSpy.emitWithAck.and.resolveTo({ ok: true });
    supabaseSpy = jasmine.createSpyObj('SupabaseService', ['getSession']);
    supabaseSpy.getSession.and.resolveTo(refreshedSession);

    TestBed.configureTestingModule({
      providers: [
        SessionPresenceService,
        { provide: SocketClientService, useValue: socketClientSpy },
        { provide: SupabaseService, useValue: supabaseSpy },
      ],
    });
    service = TestBed.inject(SessionPresenceService);
  });

  describe('start', () => {
    it('registers the socket with watchSession and resolves once the server acknowledges it', async () => {
      await expectAsync(service.start(session)).toBeResolved();

      expect(socketClientSpy.emitWithAck).toHaveBeenCalledWith(ChatEvents.WatchSession, { accessToken: 'token-abc' }, SESSION_WATCH_TIMEOUT_MS);
    });

    it('rejects with ServerUnreachable and drops the socket when no acknowledgement arrives', async () => {
      socketClientSpy.emitWithAck.and.rejectWith(new Error('operation has timed out'));

      await expectAsync(service.start(session)).toBeRejectedWithError(AuthMessages.ServerUnreachable);
      expect(socketClientSpy.disconnect).toHaveBeenCalled();
    });

    it('rejects with SessionNotConfirmed when the server answers but refuses the session', async () => {
      socketClientSpy.emitWithAck.and.resolveTo({ ok: false });

      await expectAsync(service.start(session)).toBeRejectedWithError(AuthMessages.SessionNotConfirmed);
    });

    it('does not register again for a login that is already registered', async () => {
      await service.start(session);
      await service.start(session);

      expect(socketClientSpy.emitWithAck).toHaveBeenCalledTimes(1);
    });

    it('registers again after stop()', async () => {
      await service.start(session);
      service.stop();
      await service.start(session);

      expect(socketClientSpy.emitWithAck).toHaveBeenCalledTimes(2);
    });

    it('close() stops watching and disconnects the socket, so the next login registers again', async () => {
      await service.start(session);
      service.close();
      await service.start(session);

      expect(socketClientSpy.disconnect).toHaveBeenCalled();
      expect(socketClientSpy.emitWithAck).toHaveBeenCalledTimes(2);
    });

    it('rejects when stopped while the registration is in flight', async () => {
      let resolveAck!: (value: unknown) => void;
      socketClientSpy.emitWithAck.and.returnValue(new Promise((resolve) => (resolveAck = resolve)));

      const pending = service.start(session);
      service.stop();
      resolveAck({ ok: true });

      await expectAsync(pending).toBeRejectedWithError(AuthMessages.ServerUnreachable);
    });
  });

  describe('reconnection', () => {
    let reconnected: number;
    let ended: AuthMessages[];

    beforeEach(async () => {
      reconnected = 0;
      ended = [];
      service.reconnected$.subscribe(() => reconnected++);
      service.ended$.subscribe((message) => ended.push(message));
      await service.start(session);
      socketClientSpy.emitWithAck.calls.reset();
    });

    it('does not re-register on the first connect of the socket', async () => {
      fire('connect');
      await flush();

      expect(socketClientSpy.emitWithAck).not.toHaveBeenCalled();
    });

    it('re-registers with the current token after the socket reconnects', async () => {
      fire('disconnect');
      fire('connect');
      await flush();

      expect(socketClientSpy.emitWithAck).toHaveBeenCalledWith(ChatEvents.WatchSession, { accessToken: 'token-new' }, SESSION_WATCH_TIMEOUT_MS);
      expect(reconnected).toBe(1);
      expect(ended).toEqual([]);
    });

    it('ends the session with ConnectionLost when the re-registration is refused', async () => {
      socketClientSpy.emitWithAck.and.resolveTo({ ok: false });

      fire('disconnect');
      fire('connect');
      await flush();

      expect(ended).toEqual([AuthMessages.ConnectionLost]);
      expect(reconnected).toBe(0);
    });

    it('reports ConnectionLost rather than a takeover when the lease lapsed during the outage', async () => {
      socketClientSpy.emitWithAck.and.callFake(refuseAfter(ChatEvents.SessionExpired));

      fire('disconnect');
      fire('connect');
      await flush();

      expect(ended).toEqual([AuthMessages.ConnectionLost]);
    });

    it('reports a takeover that happened during the outage as one', async () => {
      socketClientSpy.emitWithAck.and.callFake(refuseAfterRevocation);

      fire('disconnect');
      fire('connect');
      await flush();

      expect(ended).toEqual([AuthMessages.SessionRevoked]);
    });

    it('ends the session when the stored login no longer matches', async () => {
      supabaseSpy.getSession.and.resolveTo(null);

      fire('disconnect');
      fire('connect');
      await flush();

      expect(socketClientSpy.emitWithAck).not.toHaveBeenCalled();
      expect(ended).toEqual([AuthMessages.ConnectionLost]);
    });

    it('ignores reconnections after stop()', async () => {
      service.stop();

      fire('disconnect');
      fire('connect');
      await flush();

      expect(socketClientSpy.emitWithAck).not.toHaveBeenCalled();
      expect(ended).toEqual([]);
    });
  });

  describe('revocation', () => {
    it('ends the session with SessionRevoked when another device takes the account over', async () => {
      const ended: AuthMessages[] = [];
      service.ended$.subscribe((message) => ended.push(message));
      await service.start(session);

      fire(ChatEvents.SessionRevoked);

      expect(ended).toEqual([AuthMessages.SessionRevoked]);
    });

    it('ends the session with SessionExpired, not a takeover, when the lease lapsed while connected', async () => {
      const ended: AuthMessages[] = [];
      service.ended$.subscribe((message) => ended.push(message));
      await service.start(session);

      fire(ChatEvents.SessionExpired);

      expect(ended).toEqual([AuthMessages.SessionExpired]);
    });

    it('ignores a revocation received before the registration completed', async () => {
      const ended: AuthMessages[] = [];
      service.ended$.subscribe((message) => ended.push(message));
      socketClientSpy.emitWithAck.and.callFake(refuseAfterRevocation);

      await expectAsync(service.start(session)).toBeRejected();

      expect(ended).toEqual([]);
    });

    it('ends the session only once', async () => {
      const ended: AuthMessages[] = [];
      service.ended$.subscribe((message) => ended.push(message));
      await service.start(session);

      fire(ChatEvents.SessionRevoked);
      fire(ChatEvents.SessionRevoked);

      expect(ended.length).toBe(1);
    });
  });
});
