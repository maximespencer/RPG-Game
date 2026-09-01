import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { JoinGameSocketService } from './join-game-socket.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { of } from 'rxjs';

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

  it('should call initializeConnection and send GetUnlockedGames', (done) => {
    const initialGames: Game[] = [{ roomId: 'r1' } as Game];
    const updatedGames: Game[] = [{ roomId: 'r2' } as Game];

    (socketClientSpy.onObservable as jasmine.Spy<(event: string) => ReturnType<SocketClientService['onObservable']>>)
      .and.callFake((event: string) => {
        switch (event) {
          case WaitingRoomEvents.UnlockedGamesList:
            return of(initialGames);
          case WaitingRoomEvents.UnlockedGamesUpdated:
            return of(updatedGames);
          default:
            return of([]);
        }
      });

    socketClientSpy.send.and.stub();

    const results: Game[][] = [];

    service.getUnlockedGames().subscribe({
      next: (games) => {
        results.push(games);
      },
      complete: () => {
        expect(waitingRoomSocketSpy.initializeConnection).toHaveBeenCalled();
        expect(socketClientSpy.send).toHaveBeenCalledWith(WaitingRoomEvents.GetUnlockedGames);
        expect(socketClientSpy.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.UnlockedGamesList);
        expect(socketClientSpy.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.UnlockedGamesUpdated);
        expect(results).toEqual([initialGames, updatedGames]);
        done();
      },
    });
  });

  it('should return the gameMode when a matching game is found', (done) => {
    const mockGames: Game[] = [
      { roomId: 'r1', gameMode: GameType.Ctf } as Game,
      { roomId: 'r2', gameMode: GameType.Classic } as Game,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('r1').subscribe((result) => {
      expect(result).toBe(GameType.Ctf);
      done();
    });
  });

  it('should return null when no matching game is found', (done) => {
    const mockGames: Game[] = [
      { roomId: 'a', gameMode: GameType.Ctf } as Game,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('not-existing').subscribe((result) => {
      expect(result).toBeNull();
      done();
    });
  });

  it('should return null when roomId is null', (done) => {
    const mockGames: Game[] = [
      { roomId: 'x', gameMode: GameType.Ctf } as Game,
    ];

    spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType(null).subscribe((result) => {
      expect(result).toBeNull();
      done();
    });
  });

  it('should subscribe to getUnlockedGames inside getGameType', (done) => {
    const mockGames: Game[] = [{ roomId: 'r1', gameMode: GameType.Ctf } as Game];

    const getUnlockedSpy = spyOn(service, 'getUnlockedGames').and.returnValue(of(mockGames));

    service.getGameType('r1').subscribe(() => {
      expect(getUnlockedSpy).toHaveBeenCalled();
      done();
    });
  });

});
