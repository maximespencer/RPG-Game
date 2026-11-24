/* eslint-disable max-lines */
import { StatsStateService } from '@app/services/stats-state/stats-state.service';
import { mockGameSinglePlayer } from '@app/test-utils/game-mocks.test-utils';
import { MOCK_GAME_STATS } from '@app/test-utils/mock-game-stats.test-utils';
import { MOCK_PLAYER_STATS_MAP } from '@app/test-utils/mock-player-stats.test-utils';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { Game } from '@common/interfaces/game.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { StatsHandlerService } from './stats-handler.service';

describe('StatsHandlerService', () => {
  let service: StatsHandlerService;
  let mockStatsState: jest.Mocked<StatsStateService>;

  beforeEach(async () => {

    mockStatsState = {
      findStatsWithRoomId: jest.fn(),
      destroyStats: jest.fn(),
      increaseRetrivalCount: jest.fn(),
      getRetrievalCount: jest.fn(),
      createNewGameStats: jest.fn(),
      findPlayerWithId: jest.fn(),
      increaseRetrievalCount: jest.fn(),
    } as unknown as jest.Mocked<StatsStateService>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [StatsHandlerService,
        { provide: StatsStateService, useValue: mockStatsState }
      ],
    }).compile();

    service = module.get<StatsHandlerService>(StatsHandlerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getGameStats', () => {
    it('should call findStatsWithRoomId and return game stats', () => {
      const roomId = 'room';
      const mockStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      const result = service.getGameStats(roomId);

      expect(mockStatsState.findStatsWithRoomId).toHaveBeenCalledWith(roomId);
      expect(result).toBe(mockStats);
    });
  });

  describe('deleteGameStats', () => {
    it('should call destroyStats with room id', () => {
      const roomId = 'room';

      service.deleteGameStats(roomId);

      expect(mockStatsState.destroyStats).toHaveBeenCalledWith(roomId);
    });
  });

  describe('addRetrievalCount', () => {
    it('should call increaseRetrievalCount with room id', () => {
      const roomId = 'room';

      service.addRetrievalCount(roomId);

      expect(mockStatsState.increaseRetrievalCount).toHaveBeenCalledWith(roomId);
    });
  });

  describe('getRetrievalCount', () => {
    it('should call getRetrievalCount and return the count', () => {
      const roomId = 'room';
      const expectedCount = 5;
      mockStatsState.getRetrievalCount.mockReturnValue(expectedCount);

      const result = service.getRetrievalCount(roomId);

      expect(mockStatsState.getRetrievalCount).toHaveBeenCalledWith(roomId);
      expect(result).toBe(expectedCount);
    });
  });

  describe('handleCreateNewGameStats', () => {
    it('should call createNewGameStats with the game object', () => {
      const mockGame: Game = mockGameSinglePlayer();

      service.handleCreateNewGameStats(mockGame);

      expect(mockStatsState.createNewGameStats).toHaveBeenCalledWith(mockGame);
    });
  });

  describe('handleNewTurn', () => {
    it('should increment nTurns when game stats exist', () => {
      const roomId = 'room';
      const nTurns = 5;
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        nTurns,
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleNewTurn(roomId);

      expect(mockStatsState.findStatsWithRoomId).toHaveBeenCalledWith(roomId);
      expect(mockStats.nTurns).toBe(nTurns + 1);
    });
  });

  it('should not throw error when game stats do not exist', () => {
    const roomId = 'room';
    mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

    expect(() => service.handleNewTurn(roomId)).not.toThrow();
    expect(mockStatsState.findStatsWithRoomId).toHaveBeenCalledWith(roomId);
  });

  describe('handleTileVisited', () => {
    it('should add tile to both game and player visited tiles when neither has visited', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 5, y: 3 };
      const playerId = '1';
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        visitedTiles: new Set<string>(),
        playersStats: new Map(),
      };
      const mockPlayerStats = MOCK_PLAYER_STATS_MAP.get('1');
      mockStats.playersStats.set(playerId, mockPlayerStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId.mockReturnValue(mockPlayerStats);

      service.handleTileVisited(roomId, position, playerId);

      expect(mockStats.visitedTiles.has('5-3')).toBe(true);
      expect(mockPlayerStats.visitedTiles.has('5-3')).toBe(true);
    });

    it('should not add duplicate tile to visited sets', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 2, y: 4 };
      const playerId = '1';
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        visitedTiles: new Set(['2-4']),
        playersStats: new Map(),
      };
      const mockPlayerStats = MOCK_PLAYER_STATS_MAP.get('1');
      mockPlayerStats.visitedTiles = new Set<string>();
      mockPlayerStats.visitedTiles.add('2-4');
      mockStats.playersStats.set(playerId, mockPlayerStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId.mockReturnValue(mockPlayerStats);

      service.handleTileVisited(roomId, position, playerId);

      expect(mockStats.visitedTiles.size).toBe(1);
      expect(mockPlayerStats.visitedTiles.size).toBe(1);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 0, y: 0 };
      const playerId = 'player1';
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleTileVisited(roomId, position, playerId)).not.toThrow();
    });

    it('should not throw error when player stats do not exist', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 0, y: 0 };
      const playerId = 'player';
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId.mockReturnValue(undefined);

      expect(() => service.handleTileVisited(roomId, position, playerId)).not.toThrow();
    });
  });

  describe('handleUsedDoors', () => {
    it('should add door position to usedDoors set', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 3, y: 7 };
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        usedDoors: new Set<string>(),
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleUsedDoors(roomId, position);

      expect(mockStats.usedDoors.has('3-7')).toBe(true);
    });

    it('should not add duplicate door to usedDoors set', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 1, y: 2 };
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        usedDoors: new Set(['1-2']),
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleUsedDoors(roomId, position);

      expect(mockStats.usedDoors.size).toBe(1);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      const position: Vec2 = { x: 0, y: 0 };
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleUsedDoors(roomId, position)).not.toThrow();
    });
  });

  describe('handleFlagHolder', () => {
    const playerStats = (): PlayerStats => ({
      player: {}, playerId: 'p1', nCombats: 0, nVictories: 0, nDraws: 0,
      nTotalLostHP: 0, nTotalTakenHP: 0, nFlagPickups: 0, visitedTiles: new Set<string>(),
    });

    it('should count every pickup for the player, and list the holder once (3.5.5.13)', () => {
      const stats: GameStats = { ...structuredClone(MOCK_GAME_STATS), flagHolders: new Set<string>() };
      const holder = playerStats();
      mockStatsState.findStatsWithRoomId.mockReturnValue(stats);
      mockStatsState.findPlayerWithId.mockReturnValue(holder);

      service.handleFlagHolder('room', 'p1');
      service.handleFlagHolder('room', 'p1');

      expect(holder.nFlagPickups).toBe(2);
      expect(Array.from(stats.flagHolders)).toEqual(['p1']);
    });

    it('should count nothing outside a CTF game', () => {
      const stats: GameStats = { ...structuredClone(MOCK_GAME_STATS), flagHolders: undefined };
      const holder = playerStats();
      mockStatsState.findStatsWithRoomId.mockReturnValue(stats);
      mockStatsState.findPlayerWithId.mockReturnValue(holder);

      service.handleFlagHolder('room', 'p1');

      expect(holder.nFlagPickups).toBe(0);
    });
  });

  describe('handleTeleportation', () => {
    it('should count each teleportation (3.5.5.5)', () => {
      const stats: GameStats = { ...structuredClone(MOCK_GAME_STATS), nTeleportations: 0 };
      mockStatsState.findStatsWithRoomId.mockReturnValue(stats);

      service.handleTeleportation('room');
      service.handleTeleportation('room');

      expect(stats.nTeleportations).toBe(2);
    });

    it('should count nothing on a map without teleportation tiles', () => {
      const stats: GameStats = { ...structuredClone(MOCK_GAME_STATS), nTeleportations: undefined };
      mockStatsState.findStatsWithRoomId.mockReturnValue(stats);

      service.handleTeleportation('room');

      expect(stats.nTeleportations).toBeUndefined();
    });
  });

  describe('handleEndTime', () => {
    it('should set the end time for the game', () => {
      const roomId = 'room';
      const endTime = new Date('2024-12-01T10:30:00');
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleEndTime(roomId, endTime);

      expect(mockStats.endTime).toBe(endTime);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      const endTime = new Date();
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleEndTime(roomId, endTime)).not.toThrow();
    });
  });

  describe('handleGameWinner', () => {
    it('should increment attacker victories when attacker wins', () => {
      const roomId = 'room';
      const attackerId = 'attacker1';
      const defenderId = 'defender1';
      const winnerName = 'Alice';

      const attackerStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('1'), playerId: attackerId, nVictories: 0, nDraws: 0 }; // Alice
      const defenderStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('2'), playerId: defenderId, nVictories: 0, nDraws: 0 };
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
      };
      mockStats.playersStats.set(attackerId, attackerStats);
      mockStats.playersStats.set(defenderId, defenderStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(attackerStats)
        .mockReturnValueOnce(defenderStats);

      service.handleGameWinner(roomId, winnerName, attackerId, defenderId);

      expect(attackerStats.nVictories).toBe(1);
      expect(defenderStats.nVictories).toBe(0);
      expect([attackerStats.nDraws, defenderStats.nDraws]).toEqual([0, 0]);
    });

    it('should increment defender victories when defender wins', () => {
      const roomId = 'room';
      const attackerId = 'attacker1';
      const defenderId = 'defender1';
      const winnerName = 'Bob';

      const attackerStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('1'), playerId: attackerId, nVictories: 0, nDraws: 0 };
      const defenderStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('2'), playerId: defenderId, nVictories: 0, nDraws: 0 }; // Bob
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
      };
      mockStats.playersStats.set(attackerId, attackerStats);
      mockStats.playersStats.set(defenderId, defenderStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(attackerStats)
        .mockReturnValueOnce(defenderStats);

      service.handleGameWinner(roomId, winnerName, attackerId, defenderId);

      expect(attackerStats.nVictories).toBe(0);
      expect(defenderStats.nVictories).toBe(1);
    });

    it('should count a draw for both players when there is no winner', () => {
      const attackerStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('1'), nVictories: 0, nDraws: 0 };
      const defenderStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('2'), nVictories: 0, nDraws: 0 };

      mockStatsState.findStatsWithRoomId.mockReturnValue(structuredClone(MOCK_GAME_STATS));
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(attackerStats)
        .mockReturnValueOnce(defenderStats);

      service.handleGameWinner('room', undefined, 'attacker1', 'defender1');

      expect([attackerStats.nDraws, defenderStats.nDraws]).toEqual([1, 1]);
      expect([attackerStats.nVictories, defenderStats.nVictories]).toEqual([0, 0]);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleGameWinner(roomId, 'Winner', 'attacker1', 'defender1')).not.toThrow();
    });

    it('should not throw error when attacker or defender stats do not exist', () => {
      const roomId = 'test-room';
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(undefined)
        .mockReturnValueOnce(undefined);

      expect(() => service.handleGameWinner(roomId, 'Winner', 'attacker1', 'defender1')).not.toThrow();
    });
  });

  describe('handleNewCombat', () => {
    it('should increment combat count for both attacker and defender', () => {
      const roomId = 'room';
      const attackerId = 'attacker1';
      const defenderId = 'defender1';

      const attackerStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('1'), playerId: attackerId, nCombats: 0 };
      const defenderStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('2'), playerId: defenderId, nCombats: 0 };

      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map<string, PlayerStats>(),
      };
      mockStats.playersStats.set(attackerId, attackerStats);
      mockStats.playersStats.set(defenderId, defenderStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(attackerStats)
        .mockReturnValueOnce(defenderStats);

      service.handleNewCombat(roomId, attackerId, defenderId);

      expect(attackerStats.nCombats).toBe(1);
      expect(defenderStats.nCombats).toBe(1);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleNewCombat(roomId, 'attacker1', 'defender1')).not.toThrow();
    });

    it('should not throw error when player stats do not exist', () => {
      const roomId = 'room';
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId.mockReturnValue(undefined);

      expect(() => service.handleNewCombat(roomId, 'attacker1', 'defender1')).not.toThrow();
    });
  });

  describe('handleCombatDamage', () => {
    it('should update damage stats for both players correctly', () => {
      const roomId = 'room';
      const attackerId = 'attacker1';
      const defenderId = 'defender1';
      const report: CombatRoundReport = {
        damageToAttacker: 5,
        damageToDefender: 10,
      } as CombatRoundReport;

      const attackerStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('1'), playerId: attackerId, nTotalLostHP: 0, nTotalTakenHP: 0 };
      const defenderStats: PlayerStats = { ...MOCK_PLAYER_STATS_MAP.get('2'), playerId: defenderId, nTotalLostHP: 0, nTotalTakenHP: 0 };
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
      };
      mockStats.playersStats.set(attackerId, attackerStats);
      mockStats.playersStats.set(defenderId, defenderStats);

      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId
        .mockReturnValueOnce(attackerStats)
        .mockReturnValueOnce(defenderStats);

      service.handleCombatDamage(roomId, report, attackerId, defenderId);

      expect(attackerStats.nTotalLostHP).toBe(report.damageToAttacker);
      expect(attackerStats.nTotalTakenHP).toBe(report.damageToDefender);
      expect(defenderStats.nTotalLostHP).toBe(report.damageToDefender);
      expect(defenderStats.nTotalTakenHP).toBe(report.damageToAttacker);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      const report: CombatRoundReport = {
        damageToAttacker: 5,
        damageToDefender: 10,
      } as CombatRoundReport;
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleCombatDamage(roomId, report, 'attacker1', 'defender1')).not.toThrow();
    });

    it('should not throw error when player stats do not exist', () => {
      const roomId = 'room';
      const report: CombatRoundReport = {
        damageToAttacker: 5,
        damageToDefender: 10,
      } as CombatRoundReport;
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);
      mockStatsState.findPlayerWithId.mockReturnValue(undefined);

      expect(() => service.handleCombatDamage(roomId, report, 'attacker1', 'defender1')).not.toThrow();
    });
  });

  describe('handlePlayerQuit', () => {
    it('should call addRetrievalCount when player quits', () => {
      const roomId = 'room';
      const addRetrievalCountSpy = jest.spyOn(service, 'addRetrievalCount');

      service.handlePlayerQuit(roomId);

      expect(addRetrievalCountSpy).toHaveBeenCalledWith(roomId);
      expect(mockStatsState.increaseRetrievalCount).toHaveBeenCalledWith(roomId);
    });

    it('should mark the leaving player in the stats', () => {
      mockStatsState.setPlayerLeft = jest.fn();
      service.handlePlayerQuit('room', 'player1');
      expect(mockStatsState.setPlayerLeft).toHaveBeenCalledWith('room', 'player1', true);
    });
  });

  describe('handleFlagHolder', () => {
    it('should add flag holder id to flagHolders set when player has never been a holder', () => {
      const roomId = 'room';
      const playerId = 'player1';
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        flagHolders: new Set<string>(),
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleFlagHolder(roomId, playerId);

      expect(mockStats.flagHolders.has(playerId)).toBe(true);
      expect(mockStats.flagHolders.size).toBe(1);
    });

    it('should not add duplicate flag holder to flagHolders set', () => {
      const roomId = 'room';
      const playerId = 'player1';
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        flagHolders: new Set<string>(['player1']),
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      service.handleFlagHolder(roomId, playerId);

      expect(mockStats.flagHolders.size).toBe(1);
      expect(mockStats.flagHolders.has(playerId)).toBe(true);
    });

    it('should not throw error when game stats do not exist', () => {
      const roomId = 'room';
      const playerId = 'player1';
      mockStatsState.findStatsWithRoomId.mockReturnValue(undefined);

      expect(() => service.handleFlagHolder(roomId, playerId)).not.toThrow();
      expect(mockStatsState.findStatsWithRoomId).toHaveBeenCalledWith(roomId);
    });

    it('should not throw error when flagHolders is undefined', () => {
      const roomId = 'room';
      const playerId = 'player1';
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        flagHolders: undefined,
      };
      mockStatsState.findStatsWithRoomId.mockReturnValue(mockStats);

      expect(() => service.handleFlagHolder(roomId, playerId)).not.toThrow();
      expect(mockStatsState.findStatsWithRoomId).toHaveBeenCalledWith(roomId);
    });
  });

  describe('handlePlayerJoined', () => {
    it('should give a newcomer a stats line', () => {
      mockStatsState.addPlayerStats = jest.fn();
      const player = { playerId: 'new' } as Player;
      service.handlePlayerJoined('room', player, false);
      expect(mockStatsState.addPlayerStats).toHaveBeenCalledWith('room', player, undefined);
    });

    it('should stop counting a returning player as gone', () => {
      mockStatsState.decreaseRetrievalCount = jest.fn();
      mockStatsState.setPlayerLeft = jest.fn();
      service.handlePlayerJoined('room', { playerId: 'back' } as Player, true);
      expect(mockStatsState.decreaseRetrievalCount).toHaveBeenCalledWith('room');
      expect(mockStatsState.setPlayerLeft).toHaveBeenCalledWith('room', 'back', false);
    });
  });

});
