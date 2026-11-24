import { MOCK_GAME_STATS } from '@app/test-utils/mock-game-stats.test-utils';
import { MOCK_PLAYER_STATS_MAP } from '@app/test-utils/mock-player-stats.test-utils';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Character } from '@common/interfaces/character.interface';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { Team } from '@common/enums/team.enum';
import { Game } from '@common/interfaces/game.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { StatsStateService } from './stats-state.service';

describe('StatsService', () => {
  let service: StatsStateService;

  let mockGame: Game;


  beforeEach(async () => {

    mockGame = {
      roomId: 'testId',
      gameMode: GameType.Classic,
      board: {
        tiles: [
          { type: TileType.Moon, position: { x: 0, y: 0 }, items: [] },
          { type: TileType.Teleportation, position: { x: 1, y: 1 }, items: [] },
        ],
      },
      players: [
        {
          playerId: 'player1',
          isVirtual: false,
          character: {
            characterName: 'Test Player',
            avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true },
          } as Character,
        } as Player,
        {
          playerId: 'player2',
          isVirtual: true,
          character: {
            characterName: 'Virtual Player',
            avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: true },
          } as Character,
        } as Player,
      ],
    } as Game;

    const module: TestingModule = await Test.createTestingModule({
      providers: [StatsStateService],
    }).compile();

    service = module.get<StatsStateService>(StatsStateService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createNewGameStats', () => {
    it('should create new game stats and add them to the map', () => {

      service.createNewGameStats(mockGame);

      const stats = service.findStatsWithRoomId(mockGame.roomId);
      expect(stats).toBeDefined();
      expect(stats.roomId).toBe(mockGame.roomId);
      expect(stats.board).toBe(mockGame.board);
      expect(stats.playersStats.size).toBe(2);
      expect(stats.nTurns).toBe(0);
      expect(stats.visitedTiles).toEqual(new Set());
      expect(stats.usedDoors).toEqual(new Set());
    });

    it('should not create duplicate stats if game stats already exist', () => {
      service.createNewGameStats(mockGame);
      const firstStats = service.findStatsWithRoomId(mockGame.roomId);

      service.createNewGameStats(mockGame);
      const secondStats = service.findStatsWithRoomId(mockGame.roomId);

      expect(firstStats).toBe(secondStats);
    });

    it('should add nTeleportations property when board has teleportation tiles', () => {
      service.createNewGameStats(mockGame);

      const stats = service.findStatsWithRoomId(mockGame.roomId);
      expect(stats.nTeleportations).toBe(0);
    });

    it('should not add nTeleportations field when board has no teleportation tiles', () => {
      const game: Game = {
        ...mockGame,
        board: {
          tiles: [
            { type: TileType.Moon, position: { x: 0, y: 0 }, items: [] },
            { type: TileType.Ice, position: { x: 1, y: 1 }, items: [] },
          ],
        },
      };

      service.createNewGameStats(game);

      const stats = service.findStatsWithRoomId(game.roomId);
      expect(stats.nTeleportations).toBeUndefined();
    });

    it('should add flagHolders set for CTF game mode', () => {
      const game: Game = { ...mockGame, gameMode: GameType.Ctf };
      service.createNewGameStats(game);

      const stats = service.findStatsWithRoomId(game.roomId);

      expect(stats.flagHolders).toEqual(new Set());
    });

    it('should not add flagHolders for non-CTF game modes', () => {
      service.createNewGameStats(mockGame);

      const stats = service.findStatsWithRoomId(mockGame.roomId);
      expect(stats.flagHolders).toBeUndefined();
    });

    it('should set nStatsRetrieval to the number of virtual players', () => {
      service.createNewGameStats(mockGame);

      const retrievalCount = service.getRetrievalCount(mockGame.roomId);
      expect(retrievalCount).toBe(1);
    });

    it('should call setPlayersStatsMap', () => {
      /** Any used to spy on private method */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const spy = jest.spyOn(service as any, 'createPlayerStatsMap');

      service.createNewGameStats(mockGame);
      expect(spy).toHaveBeenCalledWith(mockGame);
    });
  });

  describe('findStatsWithRoomId', () => {
    it('should return GameStats object from its associated room id', () => {
      const mockGameStats: GameStats = structuredClone(MOCK_GAME_STATS);
      const roomId = 'mockId';
      mockGameStats.roomId = roomId;
      service['gamesStats'].set(roomId, { gameStats: mockGameStats, nStatsRetrieval: 0 });
      expect(service.findStatsWithRoomId(roomId)).toBe(mockGameStats);
    });

    it('should handle retrieving game stats that do not exist in the Map', () => {
      const roomId = 'anotherId';
      expect(service.findStatsWithRoomId(roomId)).toBeUndefined();
    });
  });

  describe('findPlayerWithId', () => {
    it('should return PlayerStats object from its associated player id', () => {
      const playerId = '1';
      const playerStats = MOCK_PLAYER_STATS_MAP.get(playerId);

      const result = service.findPlayerWithId(playerId, MOCK_PLAYER_STATS_MAP);

      expect(result).toBe(playerStats);
      expect(result.playerId).toBe(playerId);
      expect(result.player.characterName).toBe('Alice');
    });

    it('should return undefined for non-existent player', () => {
      const playerId = 'noPlayerId';

      const result = service.findPlayerWithId(playerId, MOCK_PLAYER_STATS_MAP);

      expect(result).toBeUndefined();
    });

    it('should work with empty player stats Map', () => {
      const emptyMap = new Map<string, PlayerStats>();

      const result = service.findPlayerWithId('id', emptyMap);

      expect(result).toBeUndefined();
    });
  });

  describe('destroyStats', () => {
    it('should remove game stats from the map', () => {
      const roomId1 = 'roomId1';
      const roomId2 = 'roomId2';
      const mockGameStats1: GameStats = structuredClone(MOCK_GAME_STATS);
      const mockGameStats2: GameStats = structuredClone(MOCK_GAME_STATS);
      mockGameStats1.roomId = roomId1;
      mockGameStats2.roomId = roomId2;

      service['gamesStats'].set(roomId1, { gameStats: mockGameStats1, nStatsRetrieval: 0 });
      service['gamesStats'].set(roomId2, { gameStats: mockGameStats2, nStatsRetrieval: 0 });

      const gameStatsSize = 2;

      expect(service['gamesStats'].size).toBe(gameStatsSize);
      service.destroyStats(roomId1);
      expect(service['gamesStats'].size).toBe(gameStatsSize - 1);
    });

    it('should not throw error when destroying non-existent stats', () => {
      const roomId = 'room';

      expect(() => service.destroyStats(roomId)).not.toThrow();
    });
  });

  describe('getRetrievalCount', () => {
    it('should return the correct retrieval count', () => {
      const roomId = 'room';
      const mockGameStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockGameStats.roomId = roomId;
      const expectedCount = 5;
      service['gamesStats'].set(roomId, { gameStats: mockGameStats, nStatsRetrieval: expectedCount });

      const count = service.getRetrievalCount(roomId);

      expect(count).toBe(expectedCount);
    });

    it('should return 0 for non-existent stats', () => {
      const roomId = 'room';

      const count = service.getRetrievalCount(roomId);

      expect(count).toBe(0);
    });

  });

  describe('increaseRetrievalCount', () => {
    it('should increment retrieval count by 1', () => {
      const roomId = 'room';
      const mockGameStats: GameStats = structuredClone(MOCK_GAME_STATS);
      mockGameStats.roomId = roomId;
      const nRetrieval = 3;
      service['gamesStats'].set(roomId, { gameStats: mockGameStats, nStatsRetrieval: nRetrieval });

      service.increaseRetrievalCount(roomId);

      expect(service.getRetrievalCount(roomId)).toBe(nRetrieval + 1);
    });
  });

  describe('createPlayerStatsMap', () => {
    it('should create a map with player stats for all players', () => {
      const players: Player[] = [
        {
          playerId: 'p1',
          character: {
            characterName: 'Player 1',
            avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true },
          } as Character,
        } as Player,
        {
          playerId: 'p2',
          character: {
            characterName: 'Player 2',
            avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: true },
          } as Character,
        } as Player,
      ];

      const result = service['createPlayerStatsMap']({ players } as Game);

      expect(result.size).toBe(2);
      expect(result.has('p1')).toBe(true);
      expect(result.has('p2')).toBe(true);
      expect(result.get('p1').player.characterName).toBe('Player 1');
      expect(result.get('p2').player.characterName).toBe('Player 2');
    });

    it('should initialize player stats with correct default values', () => {
      const players: Player[] = [
        {
          playerId: 'p1',
          character: {
            characterName: 'Test',
            avatarSelected: { avatar: AvatarEnum.Avatar3, isTaken: true },
          } as Character,
        } as Player,
      ];

      const result = service['createPlayerStatsMap']({ players } as Game);
      const stats = result.get('p1');

      expect(stats.nCombats).toBe(0);
      expect(stats.nVictories).toBe(0);
      expect(stats.nDraws).toBe(0);
      expect(stats.nTotalLostHP).toBe(0);
      expect(stats.nTotalTakenHP).toBe(0);
      expect(stats.visitedTiles).toEqual(new Set());
    });

    it('should record the team of each player in a CTF game', () => {
      const players = [{ playerId: 'p1', character: { characterName: 'A' } }, { playerId: 'p2', character: { characterName: 'B' } }] as Player[];
      const game = { players, teams: [{ name: Team.TeamA, members: [players[0]] }, { name: Team.TeamB, members: [players[1]] }] } as Game;

      const result = service['createPlayerStatsMap'](game);

      expect(result.get('p1').team).toBe(Team.TeamA);
      expect(result.get('p2').team).toBe(Team.TeamB);
    });

    it('should leave the team out outside CTF', () => {
      const players = [{ playerId: 'p1', character: { characterName: 'A' } }] as Player[];

      const result = service['createPlayerStatsMap']({ players } as Game);

      expect(result.get('p1').team).toBeUndefined();
    });

    it('should return empty map for empty players array', () => {
      const players: Player[] = [];

      const result = service['createPlayerStatsMap']({ players } as Game);

      expect(result.size).toBe(0);
    });
  });

  describe('getNumVirtualPlayers', () => {
    it('should return the correct number of virtual players', () => {
      const game: Game = {
        players: [
          { playerId: '1', isVirtual: false } as Player,
          { playerId: '2', isVirtual: true } as Player,
          { playerId: '3', isVirtual: true } as Player,
          { playerId: '4', isVirtual: false } as Player,
        ],
      } as Game;

      const result = service['getNumVirtualPlayers'](game);
      const nVirtualPlayers = 2;
      expect(result).toBe(nVirtualPlayers);
    });
  });

  describe('drop-in', () => {
    const game = { roomId: 'dropin', players: [], board: { tiles: [] }, gameMode: undefined } as unknown as Game;

    beforeEach(() => service.createNewGameStats(game));
    afterEach(() => service.destroyStats('dropin'));

    it('should add a stats line for a newcomer, once', () => {
      const player = { playerId: 'new', character: { characterName: 'Dave', avatarSelected: null } } as unknown as Player;
      service.addPlayerStats('dropin', player);
      service.addPlayerStats('dropin', player);
      const stats = service.findStatsWithRoomId('dropin');
      expect(stats.playersStats.size).toBe(1);
      expect(stats.playersStats.get('new').nVictories).toBe(0);
    });

    it('should mark a player as having left, then back', () => {
      const player = { playerId: 'p', character: { characterName: 'Dave', avatarSelected: null } } as unknown as Player;
      service.addPlayerStats('dropin', player);

      service.setPlayerLeft('dropin', 'p', true);
      expect(service.findStatsWithRoomId('dropin').playersStats.get('p').hasLeft).toBe(true);

      service.setPlayerLeft('dropin', 'p', false);
      expect(service.findStatsWithRoomId('dropin').playersStats.get('p').hasLeft).toBe(false);
    });

    it('should ignore an unknown player when marking departures', () => {
      expect(() => service.setPlayerLeft('dropin', 'nobody', true)).not.toThrow();
    });

    it('should lower the retrieval count without going below zero', () => {
      service.increaseRetrievalCount('dropin');
      service.decreaseRetrievalCount('dropin');
      service.decreaseRetrievalCount('dropin');
      expect(service.getRetrievalCount('dropin')).toBe(0);
    });
  });

});
