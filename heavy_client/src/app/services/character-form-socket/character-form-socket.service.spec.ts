import { DestroyRef, EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CharacterFormSocketService, GameRequestRefusedError } from './character-form-socket.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Observable, of, Subject, throwError } from 'rxjs';

describe('CharacterFormSocketService', () => {
  // The character form's lifetime; the service is root-wide and must not outlive it.
  const pageDestroyRef = () => createEnvironmentInjector([], TestBed.inject(EnvironmentInjector)).get(DestroyRef);

  let service: CharacterFormSocketService;
  let visibleMapsServiceSpy: jasmine.SpyObj<VisibleMapsService>;
  let socketClientSpy: jasmine.SpyObj<SocketClientService>;
  let waitingRoomSocketSpy: jasmine.SpyObj<WaitingRoomSocketService>;

  beforeEach(() => {
    visibleMapsServiceSpy = jasmine.createSpyObj('VisibleMapsService', ['fetchPlayableMaps']);
    socketClientSpy = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);
    waitingRoomSocketSpy = jasmine.createSpyObj('WaitingRoomSocketService', [
      'initializeConnection',
      'onOrganizerQuit'
    ]);

    TestBed.configureTestingModule({
      providers: [
        CharacterFormSocketService,
        { provide: VisibleMapsService, useValue: visibleMapsServiceSpy },
        { provide: SocketClientService, useValue: socketClientSpy },
        { provide: WaitingRoomSocketService, useValue: waitingRoomSocketSpy },
      ],
    });

    service = TestBed.inject(CharacterFormSocketService);
    spyOn(sessionStorage, 'setItem');
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should initialize connection and emit joinRoom if roomId exists', () => {
    const sendSpy = spyOn(service as unknown as { emitJoinRoom: (roomId: string) => void }, 'emitJoinRoom');
    service.initialize('room123');
    expect(waitingRoomSocketSpy.initializeConnection).toHaveBeenCalled();
    expect(sendSpy).toHaveBeenCalledWith('room123');
  });

  it('should only initialize connection if roomId is null', () => {
    const sendSpy = spyOn(service as unknown as { emitJoinRoom: (roomId: string) => void }, 'emitJoinRoom');
    service.initialize(null);
    expect(waitingRoomSocketSpy.initializeConnection).toHaveBeenCalled();
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it('should emit JoinGame event', () => {
    const player = { socketId: 'p1' } as Player;
    service.emitJoinGame('room1', player);
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.JoinGame, {
      roomId: 'room1',
      player,
    });
  });

  it('should emit GetAvailableAvatars event', () => {
    service.emitAvatars('roomX');
    expect(socketClientSpy.send).toHaveBeenCalledWith(
      WaitingRoomEvents.GetAvailableAvatars,
      'roomX'
    );
  });

  it('should emit JoinRoom event privately', () => {
    (service as unknown as { emitJoinRoom: (roomId: string) => void }).emitJoinRoom('roomABC');
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.JoinRoom, 'roomABC');
  });

  it('should emit CreateGame and return observable with game', (done) => {
    const player = { socketId: '' } as Player;
    const map = { _id: 'map1' };
    const mockGame = { roomId: 'r1', players: [player] } as Game;
    socketClientSpy.onObservable.and.returnValue(of(mockGame));

    (service as unknown as {
      emitCreateGame: (map: Map, player: Player, access: GameAccess, entryFee: number) => ReturnType<CharacterFormSocketService['emitCreateGame']>;
    })
      .emitCreateGame(map as Map, player, GameAccess.FriendsOnly, 25)
      .subscribe((result: Game) => {
        expect(socketClientSpy.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.NewGameCreated);
        expect(result).toEqual(mockGame);
        done();
      });
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.CreateGame, {
      selectedMap: map,
      player,
      access: GameAccess.FriendsOnly,
      entryFee: 25,
    });
  });

  it('should fail a creation the server refuses for want of coins', (done) => {
    const errors = new Subject<SocketError>();
    (socketClientSpy.onObservable as jasmine.Spy).and.callFake((event: string) =>
      event === WaitingRoomEvents.Error ? errors.asObservable() : new Subject().asObservable(),
    );

    (service as unknown as { emitCreateGame: (map: Map, player: Player, access: GameAccess, entryFee: number) => Observable<Game> })
      .emitCreateGame({ _id: 'map1' } as Map, {} as Player, GameAccess.Public, 500)
      .subscribe({
        error: (err: Error) => {
          expect(err).toBeInstanceOf(GameRequestRefusedError);
          expect(err.message).toBe('join.insufficientFunds');
          done();
        },
      });
    errors.next({ code: SocketErrorCode.INSUFFICIENT_FUNDS, message: 'Solde insuffisant' });
  });

  describe('createGame', () => {
    it('should create game and set organizerSocketId', (done) => {
      const player = { socketId: 'p1' } as Player;
      const mapId = 'map1';
      const map = { _id: mapId } as Map;
      const mockGame = { roomId: 'r1', players: [{ socketId: 'socket123' }] } as Game;

      visibleMapsServiceSpy.fetchPlayableMaps.and.returnValue(of([map]));
      spyOn(service as unknown as {
        emitCreateGame: (map: Map, player: Player, access: GameAccess) => ReturnType<CharacterFormSocketService['emitCreateGame']>;
      },
        'emitCreateGame')
        .and.returnValue(of(mockGame));

      service.createGame(mapId, player).subscribe((game) => {
        expect(game).toEqual(mockGame);
        expect(sessionStorage.setItem).toHaveBeenCalledWith('organizerSocketId', 'socket123');
        done();
      });
    });

    it('should handle createGame error gracefully', (done) => {
      const player = { socketId: 'p1' } as Player;
      const mapId = 'invalid';
      visibleMapsServiceSpy.fetchPlayableMaps.and.returnValue(of([]));

      service.createGame(mapId, player).subscribe({
        error: (err) => {
          expect(err.message).toContain('Erreur lors de la création du jeu');
          done();
        },
      });
    });
  });

  describe('findMap', () => {
    it('should find map successfully', (done) => {
      const mapId = 'map1';
      const map = { _id: mapId } as Map;
      visibleMapsServiceSpy.fetchPlayableMaps.and.returnValue(of([map]));

      (service as unknown as { findMap: (mapId: string) => ReturnType<CharacterFormSocketService['findMap']> })
        .findMap(mapId)
        .subscribe((found: Map) => {

          expect(found).toEqual(map);
          done();
        });
    });

    it('should throw if map not found', (done) => {
      visibleMapsServiceSpy.fetchPlayableMaps.and.returnValue(of([]));
      (service as unknown as { findMap: (mapId: string) => ReturnType<CharacterFormSocketService['findMap']> })
        .findMap('unknown')
        .subscribe({
          error: (err: Error) => {
            expect(err.message).toBe('Map introuvable');
            done();
          },
        });
    });
  });

  describe('onAvailableAvatarsList', () => {
    it('should return observable from socketClientService', () => {
      const fakeObservable = of([]);
      socketClientSpy.onObservable.and.returnValue(fakeObservable);
      const obs = service.onAvailableAvatarsList();
      expect(obs).toBeTruthy();
      expect(socketClientSpy.onObservable).toHaveBeenCalledWith(
        WaitingRoomEvents.AvailableAvatarsList
      );
    });
  });

  describe('onGameInaccessible', () => {
    it('should emit message when receiving string', (done) => {
      const subject = new Subject<string>();
      socketClientSpy.onObservable.and.returnValue(subject.asObservable());

      const result: string[] = [];
      service.onGameInaccessible().subscribe({
        next: (msg) => {
          result.push(msg);
          expect(msg).toBe('Partie inaccessible');
          done();
        },
      });

      subject.next('Partie inaccessible');
    });

    it('should emit empty message when receiving object with undefined message', (done) => {
      const subject = new Subject<Record<string, unknown>>();
      socketClientSpy.onObservable.and.returnValue(subject.asObservable());
      const values: string[] = [];

      service.onGameInaccessible().subscribe({
        next: (msg) => {
          values.push(msg);
          expect(msg).toBe('');
          done();
        },
      });

      subject.next({});
    });
  });

  describe('onGameAccessible', () => {
    it('should listen for GameAccessible event and return an observable', () => {
      const mockObservable = of(WaitingRoomEvents.GameAccessible);

      socketClientSpy.onObservable.and.returnValue(mockObservable);

      const result$ = service.onGameAccessible();

      expect(socketClientSpy.onObservable)
        .toHaveBeenCalledWith(WaitingRoomEvents.GameAccessible);

      expect(result$).toBe(mockObservable);
    });
  });

  describe('onAllEvents', () => {
    it('should stop calling a left form and drop its socket listeners', () => {
      const events: Record<string, Subject<unknown>> = {};
      const source = (event: string) => (events[event] ??= new Subject<unknown>()).asObservable();
      (socketClientSpy.onObservable as jasmine.Spy<(event: string) => Observable<unknown>>).and.callFake(source);
      waitingRoomSocketSpy.onOrganizerQuit.and.callFake(() => source('organizerLeft') as Observable<string>);
      const handlers = {
        onAvatars: jasmine.createSpy('onAvatars'),
        onGameLocked: jasmine.createSpy('onGameLocked'),
        onOrganizerQuit: jasmine.createSpy('onOrganizerQuit'),
        onGameUnlocked: jasmine.createSpy('onGameUnlocked'),
        onMapDeleted: jasmine.createSpy('onMapDeleted'),
      };
      const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
      service.onAllEvents(injector.get(DestroyRef), handlers);

      injector.destroy();
      for (const event of Object.values(events)) event.next('late');

      for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled();
      for (const event of Object.values(events)) expect(event.observed).toBeFalse();
    });

    it('should subscribe to all events correctly', () => {
      const avatars = [{ avatar: AvatarEnum.Avatar1, isTaken: false }];
      const avatars$ = of(avatars);
      const quit$ = of('Organizer left');
      const inaccessible$ = of('locked');
      const accessible$ = of(WaitingRoomEvents.GameAccessible);

      spyOn(service, 'onAvailableAvatarsList').and.returnValue(avatars$);
      spyOn(service, 'onGameInaccessible').and.returnValue(inaccessible$);
      waitingRoomSocketSpy.onOrganizerQuit.and.returnValue(quit$);
      spyOn(service, 'onGameAccessible').and.returnValue(accessible$);

      const onAvatars = jasmine.createSpy('onAvatars');
      const onGameLocked = jasmine.createSpy('onGameLocked');
      const onOrganizerQuit = jasmine.createSpy('onOrganizerQuit');
      const onGameUnlocked = jasmine.createSpy('onGameUnlocked');

      service.onAllEvents(pageDestroyRef(), { onAvatars, onGameLocked, onOrganizerQuit, onGameUnlocked });

      expect(onAvatars).toHaveBeenCalledWith(avatars);
      expect(onGameLocked).toHaveBeenCalledWith('locked');
      expect(onOrganizerQuit).toHaveBeenCalledWith('Organizer left');
      expect(onGameUnlocked).toHaveBeenCalled();
    });
  });
  it('should not emit JoinGame event if roomId is null', () => {
    const player = { socketId: 'p1' } as Player;
    socketClientSpy.send.calls.reset();
    service.emitJoinGame(null, player);
    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });

  it('should not emit GetAvailableAvatars if roomId is null', () => {
    socketClientSpy.send.calls.reset();
    service.emitAvatars(null);
    expect(socketClientSpy.send).not.toHaveBeenCalled();
  });

  it('should extract message field when receiving object with message property', (done) => {
    const subject = new Subject<{ message: string }>();
    socketClientSpy.onObservable.and.returnValue(subject.asObservable());

    service.onGameInaccessible().subscribe({
      next: (msg) => {
        expect(msg).toBe('Custom message');
        done();
      },
    });

    subject.next({ message: 'Custom message' });
  });

  it('should subscribe to onMapDeleted when callback is provided', () => {
    const avatars$ = of([]);
    const quit$ = of('Organizer left');
    const inaccessible$ = of('locked');
    const accessible$ = of(WaitingRoomEvents.GameAccessible);
    const mapDeleted$ = of('map123');

    spyOn(service, 'onAvailableAvatarsList').and.returnValue(avatars$);
    spyOn(service, 'onGameInaccessible').and.returnValue(inaccessible$);
    spyOn(service, 'onGameAccessible').and.returnValue(accessible$);
    spyOn(service, 'onMapDeleted').and.returnValue(mapDeleted$);
    waitingRoomSocketSpy.onOrganizerQuit.and.returnValue(quit$);

    const onAvatars = jasmine.createSpy('onAvatars');
    const onGameLocked = jasmine.createSpy('onGameLocked');
    const onOrganizerQuit = jasmine.createSpy('onOrganizerQuit');
    const onMapDeleted = jasmine.createSpy('onMapDeleted');
    const onGameUnlocked = jasmine.createSpy('onGameUnlocked');


    service.onAllEvents(pageDestroyRef(), { onAvatars, onGameLocked, onOrganizerQuit, onGameUnlocked, onMapDeleted });

    expect(onAvatars).toHaveBeenCalled();
    expect(onGameLocked).toHaveBeenCalledWith('locked');
    expect(onOrganizerQuit).toHaveBeenCalledWith('Organizer left');
    expect(onMapDeleted).toHaveBeenCalledWith('map123');
    expect(onGameUnlocked).toHaveBeenCalled();
  });

  it('should listen to mapDeleted event', () => {
    const obs$ = of('map42');
    socketClientSpy.onObservable.and.returnValue(obs$);

    const result$ = service.onMapDeleted();
    expect(result$).toBe(obs$);
    expect(socketClientSpy.onObservable).toHaveBeenCalledWith('mapDeleted');
  });

  it('should save empty organizerSocketId if no players exist', () => {
    const game = { players: [] } as unknown as Game;
    (service as unknown as { saveOrganizerId: (game: Game) => void }).saveOrganizerId(game);
    expect(sessionStorage.setItem).toHaveBeenCalledWith('organizerSocketId', '');
  });

  it('should handle emitCreateGame error', (done) => {
    const player = { socketId: 'p1' } as Player;
    const mapId = 'map1';
    const map = { _id: mapId } as Map;

    visibleMapsServiceSpy.fetchPlayableMaps.and.returnValue(of([map]));
    const privateService = service as unknown as { emitCreateGame: jasmine.Spy };
    spyOn(privateService, 'emitCreateGame').and.returnValue(
      throwError(() => new Error('socket error'))
    );

    service.createGame(mapId, player).subscribe({
      error: (err) => {
        expect(err.message).toContain('Erreur lors de la création du jeu');
        done();
      },
    });
  });


});
