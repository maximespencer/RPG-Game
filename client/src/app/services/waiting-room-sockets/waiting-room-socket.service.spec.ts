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
    service.initialize('room1');
    expect(service.initializeConnection).toHaveBeenCalled();
    expect(service['listenForPlayers']).toHaveBeenCalledWith('room1');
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
    service['listenForPlayers']('room1');
    expect(nextSpy).toHaveBeenCalledWith(players);
  });

  it('should not listen for players if roomId is null', () => {
    const nextSpy = spyOn(service['players$'], 'next');
    service['listenForPlayers'](null);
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

    service.setupRoom('r1', onPlayers, onKicked, onOrgLeft, onGameInit);

    expect(onPlayers).toHaveBeenCalledWith(mockPlayers);
    expect(onKicked).toHaveBeenCalledWith('You were kicked');
    expect(onOrgLeft).toHaveBeenCalledWith('Organizer left');
    expect(onGameInit).toHaveBeenCalledWith(mockGame);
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
    service['listenForPlayers']('room123');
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
