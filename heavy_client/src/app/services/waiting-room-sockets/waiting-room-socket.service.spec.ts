import { DestroyRef, EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Observable, of, Subject } from 'rxjs';
import { Socket } from 'socket.io-client';
import { WaitingRoomSocketService } from './waiting-room-socket.service';

describe('WaitingRoomSocketService', () => {
  // The waiting page's lifetime; the service is root-wide and must not outlive it.
  const pageDestroyRef = () => createEnvironmentInjector([], TestBed.inject(EnvironmentInjector)).get(DestroyRef);

  let service: WaitingRoomSocketService;
  let onObservableSubject: Subject<unknown>;
  type SocketClientServiceMock = jasmine.SpyObj<SocketClientService> & { socket?: unknown };
  let socketClientSpy: SocketClientServiceMock;

  beforeEach(() => {
    socketClientSpy = jasmine.createSpyObj('SocketClientService', [
      'isSocketAlive',
      'connect',
      'send',
      'onObservable'
    ]);

    TestBed.configureTestingModule({
      providers: [
        WaitingRoomSocketService,
        { provide: SocketClientService, useValue: socketClientSpy }
      ],
    });

    service = TestBed.inject(WaitingRoomSocketService);
    onObservableSubject = new Subject();
    socketClientSpy.onObservable.and.returnValue(onObservableSubject.asObservable());

    spyOn(sessionStorage, 'removeItem');
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should connect if socket is not alive', () => {
    socketClientSpy.isSocketAlive.and.returnValue(false);
    service.initializeConnection();
    expect(socketClientSpy.connect).toHaveBeenCalled();
  });

  it('should not connect if socket already alive', () => {
    socketClientSpy.isSocketAlive.and.returnValue(true);
    service.initializeConnection();
    expect(socketClientSpy.connect).not.toHaveBeenCalled();
  });

  it('should initialize and call listenForPlayers', () => {
    spyOn(service as WaitingRoomSocketService, 'listenForPlayers' as keyof WaitingRoomSocketService);
    spyOn(service, 'initializeConnection');
    const destroyRef = pageDestroyRef();
    service.initialize('room1', destroyRef);
    expect(service.initializeConnection).toHaveBeenCalled();
    expect(service['listenForPlayers']).toHaveBeenCalledWith('room1', destroyRef);
  });

  it('should emit getPlayers event', () => {
    service.emitGetPlayers('room1');
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.GetPlayers, 'room1');
  });

  it('should emit kickPlayer event', () => {
    service.emitKickPlayer('room1', 'p1');
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.KickPlayer, {
      roomId: 'room1',
      targetPlayerId: 'p1'
    });
  });

  it('should emit playerQuit event', () => {
    service.emitPlayerQuit('room1');
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.PlayerQuit, { roomId: 'room1' });
  });

  it('should emit startGame event', () => {
    service.emitStartGame('room1');
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.StartGame, 'room1');
  });

  it('should subscribe to onPlayersUpdated observable and update players$', () => {
    const players: Player[] = [{ socketId: 'p1' } as Player];
    socketClientSpy.onObservable.and.returnValue(of(players));

    const nextSpy = spyOn(service['players$'], 'next');
    service['listenForPlayers']('room1', pageDestroyRef());
    expect(nextSpy).toHaveBeenCalledWith(players);
  });

  it('should not listen for players if roomId is null', () => {
    const nextSpy = spyOn(service['players$'], 'next');
    service['listenForPlayers'](null, pageDestroyRef());
    expect(nextSpy).not.toHaveBeenCalled();
  });

  it('should emit undefined when kickedPlayer emits empty message', (done) => {
    const localSubject = new Subject<string>();
    socketClientSpy.onObservable.and.returnValue(localSubject.asObservable());

    const kicked$ = (service as unknown as { onKickedPlayer: () => Observable<string> }).onKickedPlayer();
    const messages: string[] = [];

    kicked$.subscribe({
      next: (msg: string) => {
        messages.push(msg);
        setTimeout(() => {
          expect(sessionStorage.removeItem).toHaveBeenCalledWith(SessionStorageKeys.PlayerName);
          expect(sessionStorage.removeItem).toHaveBeenCalledWith('organizerSocketId');
          expect(messages[0]).toBe('');
          done();
        });
      }
    });

    localSubject.next('');
  });


  it('should emit provided message when kickedPlayer emits non-empty message', (done) => {
    const localSubject = new Subject<string>();
    socketClientSpy.onObservable.and.returnValue(localSubject.asObservable());
    const kicked$ = (service as unknown as { onKickedPlayer: () => Observable<string> }).onKickedPlayer();
    kicked$.subscribe({
      next: (msg: string) => {
        expect(msg).toBe('Custom message');
        done();
      }
    });
    localSubject.next('Custom message');
  });

  it('should return onOrganizerQuit observable', () => {
    const obs = service.onOrganizerQuit();
    expect(obs).toBeTruthy();
    expect(socketClientSpy.onObservable).toHaveBeenCalledWith('organizerLeft');
  });

  it('should setupRoom correctly and call all event observables', () => {
    const mockPlayers: Player[] = [{ socketId: 'p1' } as Player];
    const mockGame: Game = { roomId: 'r1', mapId: 'm1' } as Game;

    (socketClientSpy.onObservable as jasmine.Spy<(event: string) => Observable<unknown>>)
      .and.callFake((event: string) => {

        switch (event) {
          case WaitingRoomEvents.PlayersUpdated:
            return of(mockPlayers);
          case WaitingRoomEvents.KickedPlayer:
            return of('You were kicked');
          case 'organizerLeft':
            return of('Organizer left');
          case GameEvents.GameInitialization:
            return of({ game: mockGame });
          default:
            return of();
        }
      });

    const onPlayers = jasmine.createSpy('onPlayers');
    const onKicked = jasmine.createSpy('onKicked');
    const onOrgLeft = jasmine.createSpy('onOrgLeft');
    const onGameInit = jasmine.createSpy('onGameInit');

    service.setupRoom('r1', pageDestroyRef(), { onPlayers, onKicked, onOrganizerLeft: onOrgLeft, onGameInit });

    expect(onPlayers).toHaveBeenCalledWith(mockPlayers);
    expect(onKicked).toHaveBeenCalledWith('You were kicked');
    expect(onOrgLeft).toHaveBeenCalledWith('Organizer left');
    expect(onGameInit).toHaveBeenCalledWith(mockGame);
  });

  describe('page lifetime', () => {
    let events: Record<string, Subject<unknown>>;

    beforeEach(() => {
      events = {};
      (socketClientSpy.onObservable as jasmine.Spy<(event: string) => Observable<unknown>>).and.callFake(
        (event: string) => (events[event] ??= new Subject<unknown>()).asObservable(),
      );
    });

    const noop = () => ({ onPlayers: () => undefined, onKicked: () => undefined, onOrganizerLeft: () => undefined, onGameInit: () => undefined });

    const setup = (destroyRef: DestroyRef) => {
      const callbacks = {
        onPlayers: jasmine.createSpy('onPlayers'),
        onKicked: jasmine.createSpy('onKicked'),
        onOrgLeft: jasmine.createSpy('onOrgLeft'),
        onGameInit: jasmine.createSpy('onGameInit'),
      };
      service.setupRoom('r1', destroyRef, { ...callbacks, onOrganizerLeft: callbacks.onOrgLeft });
      return callbacks;
    };

    it('should stop calling a left page and drop its socket listeners', () => {
      const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
      const callbacks = setup(injector.get(DestroyRef));

      injector.destroy();
      events[WaitingRoomEvents.PlayersUpdated].next([{ socketId: 'p1' } as Player]);
      events[WaitingRoomEvents.KickedPlayer].next('kicked');
      events[WaitingRoomEvents.OrganizerLeft].next('left');
      events[GameEvents.GameInitialization].next({ game: { roomId: 'r1' } as Game });

      expect(callbacks.onPlayers).not.toHaveBeenCalledWith([{ socketId: 'p1' } as Player]);
      expect(callbacks.onKicked).not.toHaveBeenCalled();
      expect(callbacks.onOrgLeft).not.toHaveBeenCalled();
      expect(callbacks.onGameInit).not.toHaveBeenCalled();
      for (const event of Object.values(events)) expect(event.observed).toBeFalse();
    });

    it('should start a new visit with no players from the previous room', () => {
      const first = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
      setup(first.get(DestroyRef));
      events[WaitingRoomEvents.PlayersUpdated].next([{ socketId: 'old' } as Player]);
      first.destroy();

      const callbacks = setup(pageDestroyRef());

      expect(callbacks.onPlayers).not.toHaveBeenCalledWith([{ socketId: 'old' } as Player]);
    });

    it('should navigate once when a game starts after several visits', () => {
      // Every visit's page navigates to /game on GameInitialization.
      const navigations = jasmine.createSpy('navigate to /game');
      const previousVisits = 3;
      for (let visit = 0; visit < previousVisits; visit++) {
        const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
        service.setupRoom('r1', injector.get(DestroyRef), { ...noop(), onGameInit: navigations });
        injector.destroy();
      }
      service.setupRoom('r1', pageDestroyRef(), { ...noop(), onGameInit: navigations });

      events[GameEvents.GameInitialization].next({ game: { roomId: 'r1' } as Game });

      expect(navigations).toHaveBeenCalledTimes(1);
    });
  });

  it('should not emit kickPlayer event if roomId or targetPlayerId is null', () => {
    socketClientSpy.send.calls.reset();
    service.emitKickPlayer(null, 'p1');
    service.emitKickPlayer('room1', null);
    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });

  it('should not emit startGame event if roomId is null', () => {
    socketClientSpy.send.calls.reset();
    service.emitStartGame(null);
    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });

  it('should call emitGetPlayers when listening for players', () => {
    const players: Player[] = [{ socketId: 'p1' } as Player];
    const emitSpy = spyOn(service, 'emitGetPlayers');
    socketClientSpy.onObservable.and.returnValue(of(players));
    service['listenForPlayers']('room123', pageDestroyRef());
    expect(emitSpy).toHaveBeenCalledWith('room123');
  });

  it('should call syncPlayerName and update players$ when handlePlayersUpdate is called', () => {
    const players: Player[] = [{ socketId: 'p1' } as Player];
    const syncSpy = spyOn(service as unknown as { syncPlayerName: (players: Player[]) => void }, 'syncPlayerName');
    const nextSpy = spyOn(service['players$'], 'next');

    (service as unknown as WaitingRoomSocketService)['handlePlayersUpdate'](players);

    expect(syncSpy).toHaveBeenCalledWith(players);
    expect(nextSpy).toHaveBeenCalledWith(players);
  });

  it('should do nothing if there is no stored player name', () => {
    spyOn(sessionStorage, 'getItem').and.returnValue(null);
    const setSpy = spyOn(sessionStorage, 'setItem');
    (service as unknown as WaitingRoomSocketService)['syncPlayerName']([{ socketId: '1' } as Player]);
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('should update sessionStorage if player name differs', () => {
    spyOn(sessionStorage, 'getItem').and.returnValue('OldName');
    socketClientSpy.socket = { id: 's1' } as unknown as Socket;

    const players: Player[] = [{
      socketId: 's1',
      character: { characterName: 'NewName' },
    } as unknown as Player];

    const setSpy = spyOn(sessionStorage, 'setItem');
    (service as unknown as WaitingRoomSocketService)['syncPlayerName'](players);

    expect(setSpy).toHaveBeenCalledWith(SessionStorageKeys.PlayerName, 'NewName');
  });

  it('should not update sessionStorage if player name is already correct', () => {
    spyOn(sessionStorage, 'getItem').and.returnValue('SameName');
    socketClientSpy.socket = { id: 's1' } as unknown as Socket;

    const players: Player[] = [{
      socketId: 's1',
      character: { characterName: 'SameName' },
    } as unknown as Player];

    const setSpy = spyOn(sessionStorage, 'setItem');
    (service as unknown as WaitingRoomSocketService)['syncPlayerName'](players);

    expect(setSpy).not.toHaveBeenCalled();
  });

  it('should emit JoinBot event when roomId and profile are valid', () => {
    const virtualPlayer = { profile: 'Aggressive' } as unknown as VirtualPlayer;
    service.emitAddBot('room1', virtualPlayer);

    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.JoinBot, {
      roomId: 'room1',
      profile: virtualPlayer.profile
    });
  });

  it('should not emit JoinBot event if virtualPlayer is null', () => {
    service.emitAddBot('room1', null as unknown as VirtualPlayer);
    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });

  it('should not emit JoinBot event if virtualPlayer has no profile', () => {
    const virtualPlayer = {} as unknown as VirtualPlayer;
    service.emitAddBot('room1', virtualPlayer);

    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });
});
