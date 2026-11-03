import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { DropInOutcome, JoinGameSocketService } from './join-game-socket.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
import { Observable, of, Subject } from 'rxjs';

describe('JoinGameSocketService', () => {
  let service: JoinGameSocketService;
  let waitingRoomSocketSpy: jasmine.SpyObj<WaitingRoomSocketService>;
  let socketClientSpy: jasmine.SpyObj<SocketClientService>;

  beforeEach(() => {
    waitingRoomSocketSpy = jasmine.createSpyObj('WaitingRoomSocketService', ['initializeConnection']);
    socketClientSpy = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);

    TestBed.configureTestingModule({
      providers: [
        JoinGameSocketService,
        { provide: WaitingRoomSocketService, useValue: waitingRoomSocketSpy },
        { provide: SocketClientService, useValue: socketClientSpy },
      ],
    });

    service = TestBed.inject(JoinGameSocketService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should refetch a personalized list after game or friendship invalidations', () => {
    const expectedListRequests = 3;
    const initialGames: JoinableGame[] = [{ roomId: 'r1' } as JoinableGame];
    const updatedGames: JoinableGame[] = [{ roomId: 'r2' } as JoinableGame];
    const lists = new Subject<JoinableGame[]>();
    const gamesChanged = new Subject<void>();
    const friendsChanged = new Subject<void>();

    (socketClientSpy.onObservable as jasmine.Spy<(event: string) => ReturnType<SocketClientService['onObservable']>>)
      .and.callFake((event: string) => {
        switch (event) {
          case WaitingRoomEvents.UnlockedGamesList:
            return lists;
          case WaitingRoomEvents.GamesChanged:
            return gamesChanged;
          case FRIENDS_CHANGED_EVENT:
            return friendsChanged;
          default:
            return of([]);
        }
      });

    socketClientSpy.send.and.stub();

    const results: JoinableGame[][] = [];

    const subscription = service.getUnlockedGames().subscribe((games) => results.push(games));
    lists.next(initialGames);
    gamesChanged.next();
    friendsChanged.next();
    lists.next(updatedGames);

    expect(waitingRoomSocketSpy.initializeConnection).toHaveBeenCalled();
    expect(socketClientSpy.send).toHaveBeenCalledTimes(expectedListRequests);
    expect(socketClientSpy.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.UnlockedGamesList);
    expect(socketClientSpy.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged);
    expect(socketClientSpy.onObservable).toHaveBeenCalledWith(FRIENDS_CHANGED_EVENT);
    expect(results).toEqual([initialGames, updatedGames]);
    subscription.unsubscribe();
  });

  it('should return the gameMode when a matching game is found', (done) => {
    const mockGames: JoinableGame[] = [
      { roomId: 'r1', gameMode: GameType.Ctf } as JoinableGame,
      { roomId: 'r2', gameMode: GameType.Classic } as JoinableGame,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('r1').subscribe((result) => {
      expect(result).toBe(GameType.Ctf);
      done();
    });
  });

  it('should return null when no matching game is found', (done) => {
    const mockGames: JoinableGame[] = [
      { roomId: 'a', gameMode: GameType.Ctf } as JoinableGame,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('not-existing').subscribe((result) => {
      expect(result).toBeNull();
      done();
    });
  });

  it('should return null when roomId is null', (done) => {
    const mockGames: JoinableGame[] = [
      { roomId: 'x', gameMode: GameType.Ctf } as JoinableGame,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType(null).subscribe((result) => {
      expect(result).toBeNull();
      done();
    });
  });

  it('should subscribe to getUnlockedGames inside getGameType', (done) => {
    const mockGames: JoinableGame[] = [{ roomId: 'r1', gameMode: GameType.Ctf } as JoinableGame];

    const getUnlockedSpy = spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('r1').subscribe(() => {
      expect(getUnlockedSpy).toHaveBeenCalled();
      done();
    });
  });

  describe('requestDropIn', () => {
    it('should send a drop-in without a character and resolve with the first answer', () => {
      const subjects: Record<string, Subject<unknown>> = {};
      socketClientSpy.onObservable.and.callFake(((event: string) => (subjects[event] ??= new Subject<unknown>()).asObservable()) as never);
      const outcomes: DropInOutcome[] = [];

      service.requestDropIn('live').subscribe((outcome) => outcomes.push(outcome));
      subjects[GameEvents.DropInNeedsCharacter].next({ roomId: 'live' });
      subjects[WaitingRoomEvents.Error].next({ message: 'late' });

      expect(socketClientSpy.send).toHaveBeenCalledWith(GameEvents.DropIn, { roomId: 'live' });
      expect(outcomes).toEqual([{ type: 'needsCharacter' }]);
    });

    it('should report a refusal with its message', () => {
      const subjects: Record<string, Subject<unknown>> = {};
      socketClientSpy.onObservable.and.callFake(((event: string) => (subjects[event] ??= new Subject<unknown>()).asObservable()) as never);
      const outcomes: DropInOutcome[] = [];

      service.requestDropIn('live').subscribe((outcome) => outcomes.push(outcome));
      subjects[WaitingRoomEvents.GameInaccessible].next('La partie est verrouillée.');

      expect(outcomes).toEqual([{ type: 'refused', message: 'La partie est verrouillée.' }]);
    });
  });

  it('waits for the matching server entry check, including after a warning', () => {
    const checked = new Subject<{ roomId: string }>();
    const errors = new Subject<import('@common/interfaces/socket-error.interface').SocketError>();
    socketClientSpy.onObservable.and.callFake(
      <T>(event: string) => (event === WaitingRoomEvents.GameEntryChecked ? checked : errors) as unknown as Observable<T>,
    );
    const outcomes: string[] = [];
    const subscription = service.checkEntry('room').subscribe((outcome) => outcomes.push(outcome.type));
    expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.CheckGameEntry, { roomId: 'room' });
    expect(outcomes).toEqual([]);
    checked.next({ roomId: 'other-room' });
    expect(outcomes).toEqual([]);
    checked.next({ roomId: 'room' });
    expect(outcomes).toEqual(['allowed']);
    subscription.unsubscribe();
  });

  it('treats declining the warning as cancellation rather than admitting the player', () => {
    const checked = new Subject<{ roomId: string }>();
    const errors = new Subject<import('@common/interfaces/socket-error.interface').SocketError>();
    socketClientSpy.onObservable.and.callFake(
      <T>(event: string) => (event === WaitingRoomEvents.GameEntryChecked ? checked : errors) as unknown as Observable<T>,
    );
    const outcomes: string[] = [];
    service.checkEntry('room').subscribe((outcome) => outcomes.push(outcome.type));
    errors.next({ code: 'ENTRY_CANCELLED' as import('@common/enums/socket-error-codes.enum').SocketErrorCode, message: 'cancelled' });
    expect(outcomes).toEqual(['cancelled']);
  });
  it('times out a missing server response but gives time to answer a warning', fakeAsync(() => {
    const networkTimeoutMs = 10_000;
    const events = new Map<string, Subject<unknown>>();
    socketClientSpy.onObservable.and.callFake(<T>(event: string) => {
      if (!events.has(event)) events.set(event, new Subject());
      return events.get(event) as Observable<T>;
    });
    const outcomes: string[] = [];
    service.checkEntry('room').subscribe((outcome) => outcomes.push(outcome.type));
    tick(networkTimeoutMs);
    expect(outcomes).toEqual(['refused']);
    outcomes.length = 0;
    service.checkEntry('room').subscribe((outcome) => outcomes.push(outcome.type));
    events.get('blockedUsersWarning')?.next({ data: { roomId: 'room' } });
    tick(networkTimeoutMs);
    expect(outcomes).toEqual([]);
    events.get(WaitingRoomEvents.GameEntryChecked)?.next({ roomId: 'room' });
    expect(outcomes).toEqual(['allowed']);
  }));

});
