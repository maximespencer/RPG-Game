import { StatsHandlerService } from '@app/services/stats-handler/stats-handler.service';
import { MOCK_GAME_STATS } from '@app/test-utils/mock-game-stats.test-utils';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { StatsSocketEvents } from '@common/enums/socket-events/stats-events.enum';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { SerializedGameStats } from '@common/interfaces/stats-interfaces/serialized-game-stats.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Socket } from 'socket.io';
import { StatsGateway } from './stats.gateway';

describe('StatsGateway', () => {
  let gateway: StatsGateway;
  let mockStatsHandler: jest.Mocked<StatsHandlerService>;
  let mockClient: jest.Mocked<Socket>;

  beforeEach(async () => {

    mockStatsHandler = {
      getGameStats: jest.fn(),
      addRetrievalCount: jest.fn(),
      getRetrievalCount: jest.fn(),
      deleteGameStats: jest.fn(),
    } as unknown as jest.Mocked<StatsHandlerService>;

    mockClient = {
      emit: jest.fn(),
    } as unknown as jest.Mocked<Socket>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsGateway,
        { provide: StatsHandlerService, useValue: mockStatsHandler },
      ],
    }).compile();

    gateway = module.get<StatsGateway>(StatsGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('handleMessage', () => {
    it('should get game stats, serialize them, and emit to client', () => {
      const roomId = 'room';
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStats.roomId = roomId;
      mockStats.playersStats = new Map<string, PlayerStats>([
        ['1', {
          player: { characterName: 'Test', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
          playerId: '1',
          nCombats: 5,
          nVictories: 3,
          nTotalLostHP: 10,
          nTotalTakenHP: 15,
          visitedTiles: new Set(['1-2', '3-4']),
        }],
      ]);

      mockStatsHandler.getGameStats.mockReturnValue(mockStats);
      mockStatsHandler.getRetrievalCount.mockReturnValue(0);

      gateway.handleMessage(mockClient, roomId);

      expect(mockStatsHandler.getGameStats).toHaveBeenCalledWith(roomId);
      expect(mockClient.emit).toHaveBeenCalledWith(
        StatsSocketEvents.SendStats,
        expect.objectContaining({
          gameStats: expect.any(Object),
        })
      );
    });

    it('should call handleStatsDestruction after emitting stats', () => {
      const roomId = 'room';
      const mockStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockStats.roomId = roomId;

      mockStatsHandler.getGameStats.mockReturnValue(mockStats);
      mockStatsHandler.getRetrievalCount.mockReturnValue(0);

      gateway.handleMessage(mockClient, roomId);

      expect(mockStatsHandler.addRetrievalCount).toHaveBeenCalledWith(roomId);
      expect(mockStatsHandler.getRetrievalCount).toHaveBeenCalledWith(roomId);
    });

    it('should serialize game stats correctly', () => {
      const roomId = 'room';
      const startTime = new Date('2024-01-01T10:00:00Z');
      const endTime = new Date('2024-01-01T11:00:00Z');
      const mockStats: GameStats = {
        roomId,
        board: { tiles: [] },
        playersStats: new Map([
          ['1', {
            player: { characterName: 'Player1', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
            playerId: '1',
            nCombats: 2,
            nVictories: 1,
            nTotalLostHP: 5,
            nTotalTakenHP: 8,
            visitedTiles: new Set(['0-0', '1-1']),
          }],
        ]),
        startTime,
        endTime,
        nTurns: 10,
        visitedTiles: new Set(['0-0', '1-1', '2-2']),
        usedDoors: new Set(['0-1', '1-2']),
        visitedSanctuaries: new Set(['sanctuary1']),
        nTeleportations: 3,
        flagHolders: new Set(['1']),
      };

      mockStatsHandler.getGameStats.mockReturnValue(mockStats);
      mockStatsHandler.getRetrievalCount.mockReturnValue(0);

      gateway.handleMessage(mockClient, roomId);

      const emitCall = mockClient.emit.mock.calls[0];
      const serializedStats = emitCall[1].gameStats as SerializedGameStats;

      expect(serializedStats.startTime).toBe(startTime.toISOString());
      expect(serializedStats.endTime).toBe(endTime.toISOString());
      expect(serializedStats.visitedTiles).toEqual(['0-0', '1-1', '2-2']);
      expect(serializedStats.usedDoors).toEqual(['0-1', '1-2']);
      expect(serializedStats.visitedSanctuaries).toEqual(['sanctuary1']);
      expect(serializedStats.flagHolders).toEqual(['1']);
      expect(serializedStats.playersStats).toHaveLength(1);
      expect(serializedStats.playersStats[0][0]).toBe('1');
      expect(serializedStats.playersStats[0][1].visitedTiles).toEqual(['0-0', '1-1']);
    });
  });

  describe('serializeGameStats', () => {
    it('should convert dates to ISO strings', () => {
      const startTime = new Date('2024-01-15T08:30:00Z');
      const endTime = new Date('2024-01-15T09:45:00Z');
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        startTime,
        endTime,
        playersStats: new Map(),
        visitedTiles: new Set(),
        usedDoors: new Set(),
        visitedSanctuaries: new Set(),
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(result.startTime).toBe(startTime.toISOString());
      expect(result.endTime).toBe(endTime.toISOString());
    });

    it('should convert Set to Array for visitedTiles, usedDoors, and visitedSanctuaries', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
        visitedTiles: new Set(['1-1', '2-2', '3-3']),
        usedDoors: new Set(['1-1', '4-4']),
        visitedSanctuaries: new Set(['s1', 's2', 's3']),
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(Array.isArray(result.visitedTiles)).toBe(true);
      expect(result.visitedTiles).toEqual(expect.arrayContaining(['1-1', '2-2', '3-3']));
      expect(Array.isArray(result.usedDoors)).toBe(true);
      expect(result.usedDoors).toEqual(expect.arrayContaining(['1-1', '4-4']));
      expect(Array.isArray(result.visitedSanctuaries)).toBe(true);
      expect(result.visitedSanctuaries).toEqual(expect.arrayContaining(['s1', 's2', 's3']));
    });

    it('should convert playersStats Map to array of entries', () => {
      const playerStats1: PlayerStats = {
        player: { characterName: 'Alice', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
        playerId: '1',
        nCombats: 3,
        nVictories: 2,
        nTotalLostHP: 10,
        nTotalTakenHP: 15,
        visitedTiles: new Set(['0-0', '1-1']),
      };
      const playerStats2: PlayerStats = {
        player: { characterName: 'Bob', avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: true } },
        playerId: '2',
        nCombats: 5,
        nVictories: 1,
        nTotalLostHP: 20,
        nTotalTakenHP: 8,
        visitedTiles: new Set(['2-2', '3-3']),
      };

      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map([
          ['1', playerStats1],
          ['2', playerStats2],
        ]),
        visitedTiles: new Set(),
        usedDoors: new Set(),
        visitedSanctuaries: new Set(),
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(Array.isArray(result.playersStats)).toBe(true);
      expect(result.playersStats).toHaveLength(2);
      expect(result.playersStats[0][0]).toBe('1');
      expect(result.playersStats[0][1].player.characterName).toBe('Alice');
      expect(result.playersStats[0][1].visitedTiles).toEqual(['0-0', '1-1']);
      expect(result.playersStats[1][0]).toBe('2');
      expect(result.playersStats[1][1].player.characterName).toBe('Bob');
      expect(result.playersStats[1][1].visitedTiles).toEqual(['2-2', '3-3']);
    });

    it('should list the players still in the game first and those who left last, otherwise in join order', () => {
      const playerStats = (playerId: string, hasLeft?: boolean): PlayerStats => ({
        player: { characterName: playerId, avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
        playerId,
        nCombats: 0,
        nVictories: 0,
        nTotalLostHP: 0,
        nTotalTakenHP: 0,
        visitedTiles: new Set(),
        hasLeft,
      });
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map([
          ['left-1', playerStats('left-1', true)],
          ['active-1', playerStats('active-1')],
          ['left-2', playerStats('left-2', true)],
          ['dropped-in', playerStats('dropped-in', false)],
        ]),
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(result.playersStats.map(([id]) => id)).toEqual(['active-1', 'dropped-in', 'left-1', 'left-2']);
    });

    it('should convert flagHolders Set to Array when present', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
        visitedTiles: new Set(),
        usedDoors: new Set(),
        visitedSanctuaries: new Set(),
        flagHolders: new Set(['1', '2', '3']),
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(Array.isArray(result.flagHolders)).toBe(true);
      expect(result.flagHolders).toEqual(expect.arrayContaining(['1', '2', '3']));
    });

    it('should set flagHolders to undefined when not present', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        playersStats: new Map(),
        visitedTiles: new Set(),
        usedDoors: new Set(),
        visitedSanctuaries: new Set(),
        flagHolders: undefined,
      };

      const result = gateway['serializeGameStats'](mockStats);

      expect(result.flagHolders).toBeUndefined();
    });
  });

  describe('handleStatsDestruction', () => {
    it('should increment retrieval count', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        roomId: 'room',
        playersStats: new Map([
          ['1', {} as PlayerStats],
          ['2', {} as PlayerStats],
        ]),
      };
      const nRetrieval = 0;
      mockStatsHandler.getRetrievalCount.mockReturnValue(nRetrieval);

      gateway['handleStatsDestruction'](mockStats);

      expect(mockStatsHandler.addRetrievalCount).toHaveBeenCalledWith('room');
    });

    it('should delete stats when retrieval count equals number of players', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        roomId: 'room',
        playersStats: new Map([
          ['1', {} as PlayerStats],
          ['2', {} as PlayerStats],
        ]),
      };
      const nRetrieval = 2;
      mockStatsHandler.getRetrievalCount.mockReturnValue(nRetrieval);

      gateway['handleStatsDestruction'](mockStats);

      expect(mockStatsHandler.deleteGameStats).toHaveBeenCalledWith('room');
    });

    it('should delete stats when retrieval count is bigger than number of players', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        roomId: 'room',
        playersStats: new Map([
          ['1', {} as PlayerStats],
          ['2', {} as PlayerStats],
        ]),
      };
      const nRetrieval = 3;
      mockStatsHandler.getRetrievalCount.mockReturnValue(nRetrieval);

      gateway['handleStatsDestruction'](mockStats);

      expect(mockStatsHandler.deleteGameStats).toHaveBeenCalledWith('room');
    });

    it('should not delete stats when retrieval count is less than number of players', () => {
      const mockStats: GameStats = {
        ...structuredClone(MOCK_GAME_STATS),
        roomId: 'room',
        playersStats: new Map([
          ['1', {} as PlayerStats],
          ['2', {} as PlayerStats],
          ['3', {} as PlayerStats],
        ]),
      };
      const nRetrieval = 2;
      mockStatsHandler.getRetrievalCount.mockReturnValue(nRetrieval);

      gateway['handleStatsDestruction'](mockStats);

      expect(mockStatsHandler.deleteGameStats).not.toHaveBeenCalled();
    });
  });
});
