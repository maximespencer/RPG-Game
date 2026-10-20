/* eslint-disable max-lines */
import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { CombatService } from '@app/services/combat/combat.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { TimerService } from '@app/services/timer/timer.service';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { GameType } from '@common/enums/game-type.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { Team } from '@common/enums/team.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { CombatCoordinatorService } from './combat-coordinator.service';

jest.mock('@app/utils/game-delay.utils', () => ({
  // Because it is the name of a class
  // eslint-disable-next-line @typescript-eslint/naming-convention
  GameDelayUtils: {
    delayRandom: jest.fn().mockResolvedValue(undefined),
  },
}));

const REGISTER_CONST = 8;
const COMBAT_TIMER_CONST = 10;
const DEFENDER_HP = 6;

describe('CombatCoordinatorService', () => {
  let service: CombatCoordinatorService;
  let mockCombatService: jest.Mocked<Partial<CombatService>>;
  let mockCombatState: jest.Mocked<Partial<CombatStateService>>;
  let mockTimerService: jest.Mocked<Partial<TimerService>>;
  let mockCombatTimerService: jest.Mocked<Partial<CombatTimerService>>;
  let mockRoomsService: jest.Mocked<Partial<RoomsService>>;
  let mockEventEmitter: jest.Mocked<Partial<EventEmitter2>>;

  const noop = () => undefined;

  beforeEach(async () => {
    mockCombatService = {
      startCombat: jest.fn(),
      makeChoice: jest.fn(),
      getCombat: jest.fn(),
      forceEndCombatOnAbandon: jest.fn(),
    };

    mockCombatState = {
      checkGameWinner: jest.fn(),
      resetLoserPosition: jest.fn(),
      restoreLifePointsAfterCombat: jest.fn(),
    };

    mockTimerService = {
      pauseTimer: jest.fn(),
      resumeTimer: jest.fn(),
      stopTimer: jest.fn(),
    };

    mockCombatTimerService = {
      startCombatTimer: jest.fn(),
      stopCombatTimer: jest.fn(),
      onCombatTick: jest.fn(),
    };

    mockRoomsService = {
      findGameByRoomId: jest.fn(),
      getTeamOfPlayer: jest.fn(),
      deleteGame: jest.fn(),
    };

    mockEventEmitter = {
      emit: jest.fn(),
      on: jest.fn(),
      once: jest.fn(),
      removeListener: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CombatCoordinatorService,
        { provide: CombatService, useValue: mockCombatService },
        { provide: CombatStateService, useValue: mockCombatState },
        { provide: TimerService, useValue: mockTimerService },
        { provide: CombatTimerService, useValue: mockCombatTimerService },
        { provide: RoomsService, useValue: mockRoomsService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<CombatCoordinatorService>(CombatCoordinatorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('afterInit', () => {
    it('should wrap startCombatTimer and call registerEmitCallback on tick', () => {
      const registerCb = jest.fn();
      const originalStart = jest.fn();
      const fakeCombat = { roomId: 'room1' } as Combat;

      mockCombatTimerService.startCombatTimer = originalStart;
      mockCombatService.getCombat.mockReturnValue(fakeCombat);

      service.afterInit(registerCb);

      mockCombatTimerService.onCombatTick.mockImplementation((_roomId, tickCb) => {
        tickCb(REGISTER_CONST);
      });

      mockCombatTimerService.startCombatTimer('c1', COMBAT_TIMER_CONST, noop);

      expect(registerCb).toHaveBeenCalledWith('room1', REGISTER_CONST);
      expect(originalStart).toHaveBeenCalled();
    });

    it('should not call registerEmitCallback when combat is null', () => {
      const mockTick = 5;
      const registerCb = jest.fn();
      const originalStart = jest.fn();

      mockCombatTimerService.startCombatTimer = originalStart;
      mockCombatService.getCombat.mockReturnValue(null);

      service.afterInit(registerCb);

      mockCombatTimerService.onCombatTick.mockImplementation((_roomId, tickCb) => {
        tickCb(mockTick);
      });

      mockCombatTimerService.startCombatTimer('c1', COMBAT_TIMER_CONST, noop);

      expect(registerCb).not.toHaveBeenCalled();
      expect(originalStart).toHaveBeenCalled();
    });
  });

  describe('getBoard', () => {
    it('should return stored board', () => {
      const board = { tiles: [] } as GameBoard;
      service['combatBoards'].set('c42', board);

      expect(service.getBoard('c42')).toBe(board);
    });
  });

  describe('handleCombatEnd', () => {
    it('should restore life points, reset loser position and return correct structure', () => {
      const mockBoard = { tiles: [] } as GameBoard;

      const combat = {
        attacker: { player: { nLifePoints: 10 } },
        defender: { player: { nLifePoints: 6 } },
        roomId: 'r1',
      } as unknown as Combat;

      mockCombatState.resetLoserPosition.mockReturnValue({
        updatedBoard: mockBoard,
        updatedPlayers: ['A', 'B'] as unknown as Player[],
      });

      const result = service.handleCombatEnd(combat, mockBoard);

      expect(mockCombatState.restoreLifePointsAfterCombat).toHaveBeenCalledWith(combat);
      expect(mockCombatState.resetLoserPosition).toHaveBeenCalledWith(combat, mockBoard);

      expect(result.originalAttackerHP).toBe(COMBAT_TIMER_CONST);
      expect(result.originalDefenderHP).toBe(DEFENDER_HP);
      expect(result.updatedBoard).toBe(mockBoard);
      expect(result.updatedPlayers).toEqual(['A', 'B']);
    });
  });

  describe('resetLoserPosition', () => {
    it('should forward to combatState.resetLoserPosition', () => {
      const combat = {} as Combat;
      const board = {} as GameBoard;

      service.resetLoserPosition(combat, board);

      expect(mockCombatState.resetLoserPosition).toHaveBeenCalledWith(combat, board);
    });
  });

  describe('restoreLifePointsAfterCombat', () => {
    it('should forward to combatState.restoreLifePointsAfterCombat', () => {
      const combat = {} as Combat;

      service.restoreLifePointsAfterCombat(combat);

      expect(mockCombatState.restoreLifePointsAfterCombat).toHaveBeenCalledWith(combat);
    });
  });

  describe('startCombat', () => {
    it('should ignore when same team in CTF', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Ctf } as Game);
      mockRoomsService.getTeamOfPlayer.mockReturnValue(Team.TeamA);

      const result = service.startCombat(
        {
          roomId: 'r1',
          combatRoomId: 'c1',
          attacker: { player: { character: { characterName: 'p1' } } } as CombatPlayer,
          defender: { player: { character: { characterName: 'p2' } } } as CombatPlayer,
          board: {} as GameBoard,
        },
        jest.fn(),
      );

      expect(result).toEqual({ type: 'IGNORED_SAME_TEAM' });
    });

    it('should call pauseTimer, store board, and call startCombat', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Classic } as Game);
      mockCombatService.startCombat.mockReturnValue({ roomId: 'combat123' } as Combat);

      const cb = jest.fn();

      const result = service.startCombat(
        {
          roomId: 'r1',
          combatRoomId: 'c1',
          attacker: {} as CombatPlayer,
          defender: {} as CombatPlayer,
          board: { tiles: [] } as GameBoard,
        },
        cb,
      );

      expect(mockTimerService.pauseTimer).toHaveBeenCalledWith('r1');
      expect(mockCombatService.startCombat).toHaveBeenCalled();
      expect(result.type).toBe('STARTED');
    });

    it('should call onCombatEndCallback when combat ends', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Classic } as Game);

      const endedCombat = { roomId: 'r1' } as Combat;
      const report = { winner: 'p1' } as unknown as CombatRoundReport;
      const cb = jest.fn();

      mockCombatService.startCombat.mockImplementation((data) => {
        data.onCombatEnd(endedCombat, report);
        return endedCombat;
      });

      service.startCombat(
        {
          roomId: 'r1',
          combatRoomId: 'c1',
          attacker: {} as CombatPlayer,
          defender: {} as CombatPlayer,
          board: { tiles: [] } as GameBoard,
        },
        cb,
      );

      expect(cb).toHaveBeenCalledWith(endedCombat, report);
    });

    it('should start combat when players are on different teams in CTF', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Ctf } as Game);
      mockRoomsService.getTeamOfPlayer.mockReturnValueOnce(Team.TeamA).mockReturnValueOnce(Team.TeamB);
      mockCombatService.startCombat.mockReturnValue({ roomId: 'combat123' } as Combat);

      const cb = jest.fn();

      const result = service.startCombat(
        {
          roomId: 'r1',
          combatRoomId: 'c1',
          attacker: { player: { character: { characterName: 'p1' } } } as CombatPlayer,
          defender: { player: { character: { characterName: 'p2' } } } as CombatPlayer,
          board: { tiles: [] } as GameBoard,
        },
        cb,
      );

      expect(mockTimerService.pauseTimer).toHaveBeenCalledWith('r1');
      expect(mockCombatService.startCombat).toHaveBeenCalled();
      expect(result.type).toBe('STARTED');
    });
  });

  describe('makeChoice', () => {
    it('should ignore if board not found', () => {
      const cb = jest.fn();

      service.makeChoice(
        {
          combatRoomId: 'unknown',
          playerName: 'Bob',
          choice: CombatChoice.Attack,
        },
        cb,
      );

      expect(mockCombatService.makeChoice).not.toHaveBeenCalled();
    });

    it('should forward to combatService.makeChoice', () => {
      service['combatBoards'].set('c1', {} as GameBoard);

      const cb = jest.fn();

      service.makeChoice(
        {
          combatRoomId: 'c1',
          playerName: 'Bob',
          choice: CombatChoice.Attack,
        },
        cb,
      );

      expect(mockCombatService.makeChoice).toHaveBeenCalled();
    });

    it('should call onCombatEndCallback when combat ends after choice', () => {
      service['combatBoards'].set('c1', {} as GameBoard);

      const endedCombat = { combatRoomId: 'c1' } as Combat;
      const report = { winner: 'Bob' } as unknown as CombatRoundReport;
      const cb = jest.fn();

      mockCombatService.makeChoice.mockImplementation((data) => {
        data.onCombatEnd(endedCombat, report);
      });

      service.makeChoice(
        {
          combatRoomId: 'c1',
          playerName: 'Bob',
          choice: CombatChoice.Attack,
        },
        cb,
      );

      expect(cb).toHaveBeenCalledWith(endedCombat, report);
    });

    describe('closePopup', () => {
      it('should resume timer', () => {
        service.closePopup('r1');
        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
      });
    });

    describe('handleCombatRoundEnd', () => {
      it('should return GAME_OVER when Classic and winner found', () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Classic } as Game);
        mockCombatState.checkGameWinner.mockReturnValue('WINNER');

        const result = service.handleCombatRoundEnd({ roomId: 'r1' } as Combat);

        expect(result).toEqual({ type: 'GAME_OVER', payload: 'WINNER' });
      });

      it('should return null when no winner', () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Classic } as Game);
        mockCombatState.checkGameWinner.mockReturnValue(null);

        const result = service.handleCombatRoundEnd({ roomId: 'r1' } as Combat);

        expect(result).toBeNull();
      });

      it('should return undefined when game is not found', () => {
        mockRoomsService.findGameByRoomId.mockReturnValue(null);

        const result = service.handleCombatRoundEnd({ roomId: 'unknown' } as Combat);

        expect(result).toBeUndefined();
      });

      it('should return null for CTF mode without checking winner', () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({ gameMode: GameType.Ctf } as Game);

        const result = service.handleCombatRoundEnd({ roomId: 'r1' } as Combat);

        expect(mockCombatState.checkGameWinner).not.toHaveBeenCalled();
        expect(result).toBeNull();
      });
    });

    describe('startNewRound', () => {
      it('should call combatService.startCombat', () => {
        const cb = jest.fn();

        service.startNewRound(
          {
            roomId: 'r1',
            combatRoomId: 'c1',
            attacker: {} as CombatPlayer,
            defender: {} as CombatPlayer,
          } as Combat,
          {} as GameBoard,
          cb,
        );

        expect(mockCombatService.startCombat).toHaveBeenCalled();
      });

      it('should call onCombatEndCallback when new round combat ends', () => {
        const endedCombat = { roomId: 'r1', combatRoomId: 'c1' } as Combat;
        const report = { winner: 'attacker' } as unknown as CombatRoundReport;
        const cb = jest.fn();

        mockCombatService.startCombat.mockImplementation((data) => {
          data.onCombatEnd(endedCombat, report);
          return endedCombat;
        });

        service.startNewRound(
          {
            roomId: 'r1',
            combatRoomId: 'c1',
            attacker: {} as CombatPlayer,
            defender: {} as CombatPlayer,
          } as Combat,
          {} as GameBoard,
          cb,
        );

        expect(cb).toHaveBeenCalledWith(endedCombat, report);
      });
    });

    describe('cleanupAfterGameEnd', () => {
      it('should stop timers, clear data, delete board and game', () => {
        service['combatBoards'].set('c1', {} as GameBoard);

        service.cleanupAfterGameEnd({
          roomId: 'r1',
          combatRoomId: 'c1',
        } as Combat);

        expect(mockTimerService.stopTimer).toHaveBeenCalledWith('r1');
        expect(mockCombatTimerService.stopCombatTimer).toHaveBeenCalledWith('c1');
        expect(mockRoomsService.deleteGame).toHaveBeenCalledWith('r1');
        expect(service.getBoard('c1')).toBeUndefined();
      });
    });

    describe('deleteCombatBoard', () => {
      it('should remove board', () => {
        service['combatBoards'].set('c1', {} as GameBoard);
        service.deleteCombatBoard({ combatRoomId: 'c1' } as Combat);
        expect(service.getBoard('c1')).toBeUndefined();
      });
    });

    describe('forceEndCombatOnAbandon', () => {
      it('should forward to service', () => {
        service.forceEndCombatOnAbandon('Bob', 'r1');
        expect(mockCombatService.forceEndCombatOnAbandon).toHaveBeenCalledWith('Bob', 'r1');
      });
    });

    describe('handleVirtualPlayerCombatEnd', () => {
      it('should return early when game is not found', async () => {
        mockRoomsService.findGameByRoomId.mockReturnValue(null);

        await service.handleVirtualPlayerCombatEnd({ roomId: 'unknown' } as Combat);

        expect(mockTimerService.resumeTimer).not.toHaveBeenCalled();
        expect(mockEventEmitter.emit).not.toHaveBeenCalled();
      });

      it('should return early when currPlayer is undefined', async () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: undefined,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'p1' } },
          defender: { player: { playerId: 'p2' } },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).not.toHaveBeenCalled();
        expect(mockEventEmitter.emit).not.toHaveBeenCalled();
      });

      it('should return early when current player is not virtual', async () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: { isVirtual: false, playerId: 'p1' },
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'p1' } },
          defender: { player: { playerId: 'p2' } },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).not.toHaveBeenCalled();
        expect(mockEventEmitter.emit).not.toHaveBeenCalled();
      });

      it('should return early when virtual player is not in combat', async () => {
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: { isVirtual: true, playerId: 'p3' },
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'p1' } },
          defender: { player: { playerId: 'p2' } },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).not.toHaveBeenCalled();
        expect(mockEventEmitter.emit).not.toHaveBeenCalled();
      });

      it('should emit VirtualPlayerCombatEnded when virtual player wins as attacker', async () => {
        const virtualPlayer = { isVirtual: true, playerId: 'vp1' };
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: virtualPlayer,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'vp1' } },
          defender: { player: { playerId: 'p2' } },
          winner: { playerId: 'vp1' },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          CombatEvents.VirtualPlayerCombatEnded,
          { roomId: 'r1', playerId: 'vp1' },
        );
      });

      it('should emit VirtualPlayerCombatEnded when virtual player wins as defender', async () => {
        const virtualPlayer = { isVirtual: true, playerId: 'vp1' };
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: virtualPlayer,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'p2' } },
          defender: { player: { playerId: 'vp1' } },
          winner: { playerId: 'vp1' },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          CombatEvents.VirtualPlayerCombatEnded,
          { roomId: 'r1', playerId: 'vp1' },
        );
      });

      it('should emit VirtualPlayerTurnEnded when virtual player loses', async () => {
        const virtualPlayer = { isVirtual: true, playerId: 'vp1' };
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: virtualPlayer,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'vp1' } },
          defender: { player: { playerId: 'p2' } },
          winner: { playerId: 'p2' },
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          TurnEvents.VirtualPlayerTurnEnded,
          { roomId: 'r1', playerId: 'vp1' },
        );
      });

      it('should emit VirtualPlayerTurnEnded when there is no winner', async () => {
        const virtualPlayer = { isVirtual: true, playerId: 'vp1' };
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: virtualPlayer,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'vp1' } },
          defender: { player: { playerId: 'p2' } },
          winner: null,
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          TurnEvents.VirtualPlayerTurnEnded,
          { roomId: 'r1', playerId: 'vp1' },
        );
      });

      it('should emit VirtualPlayerTurnEnded when winner is undefined', async () => {
        const virtualPlayer = { isVirtual: true, playerId: 'vp1' };
        mockRoomsService.findGameByRoomId.mockReturnValue({
          currPlayer: virtualPlayer,
        } as unknown as Game);

        await service.handleVirtualPlayerCombatEnd({
          roomId: 'r1',
          attacker: { player: { playerId: 'vp1' } },
          defender: { player: { playerId: 'p2' } },
          winner: undefined,
        } as unknown as Combat);

        expect(mockTimerService.resumeTimer).toHaveBeenCalledWith('r1');
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(
          TurnEvents.VirtualPlayerTurnEnded,
          { roomId: 'r1', playerId: 'vp1' },
        );
      });
    });

    describe('getCombatPlayerData', () => {
      it('should return null when combat is not found', () => {
        mockCombatService.getCombat.mockReturnValue(null);

        const result = service.getCombatPlayerData('unknown', 'attacker');

        expect(result).toBeNull();
      });

      it('should return attacker when role is attacker', () => {
        const attacker = { player: { playerId: 'a1' } } as CombatPlayer;
        const defender = { player: { playerId: 'd1' } } as CombatPlayer;

        mockCombatService.getCombat.mockReturnValue({
          attacker,
          defender,
        } as Combat);

        const result = service.getCombatPlayerData('r1', 'attacker');

        expect(result).toBe(attacker);
      });

      it('should return defender when role is defender', () => {
        const attacker = { player: { playerId: 'a1' } } as CombatPlayer;
        const defender = { player: { playerId: 'd1' } } as CombatPlayer;

        mockCombatService.getCombat.mockReturnValue({
          attacker,
          defender,
        } as Combat);

        const result = service.getCombatPlayerData('r1', 'defender');

        expect(result).toBe(defender);
      });
    });
  });
});
