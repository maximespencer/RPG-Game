import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { of } from 'rxjs';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { CombatSocketService } from './combat-socket.service';

describe('CombatSocketService', () => {
  let service: CombatSocketService;
  let mockSocketClientService: jasmine.SpyObj<SocketClientService>;

  const mockPlayer1 = { ...mockPlayers[0] };
  const mockPlayer2 = { ...mockPlayers[1] };

  const mockCombatPlayer1: CombatPlayer = {
    player: {
      ...mockPlayer1,
    },
    isOnIce: false,
    choice: undefined,
  };

  const mockCombatPlayer2: CombatPlayer = {
    player: {
      ...mockPlayer2,
    },
    isOnIce: false,
    choice: undefined,
  };

  const makeMockCombat = (attacker: CombatPlayer, defender: CombatPlayer): Combat => ({
    roomId: 'room1',
    combatRoomId: 'combatRoom1',
    attacker,
    defender,
    isFinished: false,
    winner: null,
  });

  beforeEach(() => {
    mockSocketClientService = jasmine.createSpyObj('SocketClientService', ['onObservable', 'send']);

    TestBed.configureTestingModule({
      providers: [
        CombatSocketService,
        { provide: SocketClientService, useValue: mockSocketClientService },
      ],
    });

    service = TestBed.inject(CombatSocketService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Send methods', () => {
    it('startCombat should send StartCombat event', () => {
      const mockRoomId = 'room1';
      const mockCombatRoomId = 'mockCombat1';
      const mockAttacker = mockCombatPlayer1;
      const mockDefender = mockCombatPlayer2;
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      service.startCombat(mockRoomId, mockCombatRoomId, mockAttacker, mockDefender, mockBoard);

      expect(mockSocketClientService.send).toHaveBeenCalledWith(CombatEvents.StartCombat, {
        roomId: mockRoomId,
        combatRoomId: mockCombatRoomId,
        attacker: mockAttacker,
        defender: mockDefender,
        board: mockBoard,
      });
    });

    it('makeChoice should send MakeChoice event', () => {
      const mockCombatRoomId = 'combatRoom1';
      const mockPlayerName = 'player1';
      const mockChoice = CombatChoice.Attack;

      service.makeChoice(mockCombatRoomId, mockPlayerName, mockChoice);

      expect(mockSocketClientService.send).toHaveBeenCalledWith(CombatEvents.MakeChoice, {
        combatRoomId: mockCombatRoomId,
        playerName: mockPlayerName,
        choice: mockChoice,
      });
    });

    it('closePopup should send PopupClose event', () => {
      const mockRoomId = 'room1';
      service.closePopup(mockRoomId);
      expect(mockSocketClientService.send).toHaveBeenCalledWith(CombatEvents.PopupClose, mockRoomId);
    });
  });

  describe('Observables', () => {
    it('onCombatStarted should return observable from socketClient', (done) => {
      const mockAttacker = mockCombatPlayer1;
      const mockDefender = mockCombatPlayer2;
      const mockCombat = makeMockCombat(mockAttacker, mockDefender);
      mockSocketClientService.onObservable.and.returnValue(of(mockCombat));

      service.onCombatStarted().subscribe((combat) => {
        expect(combat).toEqual(mockCombat);
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.CombatStarted);
        done();
      });
    });

    it('onCombatRoundReport should return observable from socketClient', (done) => {
      const mockAttacker = mockCombatPlayer1;
      const mockDefender = mockCombatPlayer2;
      const mockCombat = makeMockCombat(mockAttacker, mockDefender);
      const mockReport: CombatRoundReport = {
        attackerName: 'TestCharacter1',
        defenderName: 'TestCharacter2',
        damageToAttacker: 2,
        damageToDefender: 1,
        attackerAttackRoll: 0,
        attackerDefenseRoll: 0,
        defenderAttackRoll: 0,
        defenderDefenseRoll: 0
      };

      mockSocketClientService.onObservable.and.returnValue(of({ combat: mockCombat, report: mockReport }));

      service.onCombatRoundReport().subscribe((payload) => {
        expect(payload).toEqual({ combat: mockCombat, report: mockReport });
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.CombatRoundReport);
        done();
      });
    });

    it('onCombatEnded should return observable from socketClient', (done) => {
      const mockAttacker = mockCombatPlayer1;
      const mockDefender = mockCombatPlayer2;
      const mockCombat = makeMockCombat(mockAttacker, mockDefender);
      const mockWinner = mockPlayers[0];
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockPlayersArray = [mockPlayer1, mockPlayer2];
      const mockRoomId = 'room1';

      mockSocketClientService.onObservable.and.returnValue(
        of({ combat: mockCombat, winner: mockWinner, board: mockBoard, players: mockPlayersArray, roomId: mockRoomId })
      );

      service.onCombatEnded().subscribe((payload) => {
        expect(payload).toEqual({
          combat: mockCombat,
          winner: mockWinner,
          board: mockBoard,
          players: mockPlayersArray,
          roomId: mockRoomId,
        });
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.CombatEnded);
        done();
      });
    });


    it('onNewRound should return observable from socketClient', (done) => {
      const mockAttacker = mockCombatPlayer1;
      const mockDefender = mockCombatPlayer2;
      const mockCombat = makeMockCombat(mockAttacker, mockDefender);
      mockSocketClientService.onObservable.and.returnValue(of(mockCombat));

      service.onNewRound().subscribe((combat) => {
        expect(combat).toEqual(mockCombat);
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.NewRound);
        done();
      });
    });

    it('onCombatTimerTick should return observable from socketClient', (done) => {
      const mockTick: TimerTickPayload = { remaining: 10 };
      mockSocketClientService.onObservable.and.returnValue(of(mockTick));

      service.onCombatTimerTick().subscribe((tick) => {
        expect(tick).toEqual(mockTick);
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.CombatTimerTick);
        done();
      });
    });
  });
});
