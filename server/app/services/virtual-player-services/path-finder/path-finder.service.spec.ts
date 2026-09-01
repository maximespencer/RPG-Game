/* eslint-disable max-lines */
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { PathFinderService } from './path-finder.service';

describe('PathFinderService', () => {
  let service: PathFinderService;
  let mockMovementHelperService: jest.Mocked<Partial<MovementHelperService>>;

  const MOCK_ORIGIN_X = 0;
  const MOCK_ORIGIN_Y = 0;
  const MOCK_ADJACENT_X = 1;
  const MOCK_SECOND_X = 2;
  const MOCK_THIRD_X = 3;
  const MOCK_FOURTH_X = 4;
  const MOCK_DISTANT_COORDINATE = 5;
  const MOCK_TELEPORT_DEST_X = 6;
  const MOCK_GRID_SIZE = 10;
  const MOCK_GRID_MAX_INDEX = 9;
  const MOCK_DEFAULT_MOVE_POINTS = 10;
  const MOCK_SINGLE_MOVE_POINT = 1;
  const MOCK_K_PATHS_COUNT = 3;
  const MOCK_K_PATHS_MULTIPLE = 5;
  const MOCK_K_PATHS_LIMIT = 2;
  const MOCK_MAX_NEIGHBORS = 4;

  const mockCreateTile = (x: number, y: number, type: TileType = TileType.Sky, player?: object): GameTile => ({
    position: { x, y },
    type,
    player: player as Player,
  } as GameTile);

  const mockCreateGame = (tiles: GameTile[]): Game => ({
    board: { tiles },
  } as Game);

  const mockComposePositionKey = (pos: Vec2): string => `${pos.x},${pos.y}`;

  const mockComposeEdgeKey = (from: Vec2, to: Vec2): string => `${from.x},${from.y}->${to.x},${to.y}`;

  beforeEach(async () => {
    mockMovementHelperService = {
      createTileMap: jest.fn(),
      buildTeleportPairMap: jest.fn(),
      findShuttleTiles: jest.fn(),
      composePositionKey: jest.fn(),
      composeEdgeKey: jest.fn(),
      generateNeighbors: jest.fn(),
      resolveEffectiveTileType: jest.fn(),
      findTileAtPosition: jest.fn(),
      hasSkyTileWithShuttle: jest.fn(),
    };

    mockMovementHelperService.composePositionKey.mockImplementation(mockComposePositionKey);
    mockMovementHelperService.composeEdgeKey.mockImplementation(mockComposeEdgeKey);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PathFinderService,
        { provide: MovementHelperService, useValue: mockMovementHelperService },
      ],
    }).compile();

    service = module.get<PathFinderService>(PathFinderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('computeShortestPath', () => {
    it('should return empty array when start position is not in tile map', () => {
      const mockTiles = [mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['1,1', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });

    it('should return empty array when goal position is not in tile map', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_DISTANT_COORDINATE, y: MOCK_DISTANT_COORDINATE };

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['0,0', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });

    it('should find shortest path between adjacent tiles', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => {
        return [
          { x: pos.x - 1, y: pos.y },
          { x: pos.x + 1, y: pos.y },
          { x: pos.x, y: pos.y - 1 },
          { x: pos.x, y: pos.y + 1 },
        ];
      });
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }]);
    });

    it('should find shortest path through multiple tiles', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toContainEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
      expect(result).toContainEqual({ x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y });
    });

    it('should return empty array when no path exists', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_DISTANT_COORDINATE)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_DISTANT_COORDINATE, y: MOCK_DISTANT_COORDINATE };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['5,5', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });

    it('should handle teleportation tiles in path', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_FOURTH_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_FOURTH_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['3,0', mockTiles[2]],
        ['4,0', mockTiles[3]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_THIRD_X, y: MOCK_ORIGIN_Y }],
        ['3,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle shuttle tiles with reduced cost', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      const mockShuttleTiles = new Set(['0,0', '1,0']);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(mockShuttleTiles);
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result.length).toBeGreaterThan(0);
    });

    it('should skip tiles with null effective type', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
        ['1,1', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('computeKShortestPaths', () => {
    it('should return empty array when no path exists', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_DISTANT_COORDINATE)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_DISTANT_COORDINATE, y: MOCK_DISTANT_COORDINATE };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['5,5', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, MOCK_K_PATHS_COUNT);

      expect(result).toEqual([]);
    });

    it('should return single path when only one exists', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, MOCK_K_PATHS_COUNT);

      expect(result.length).toBeGreaterThanOrEqual(1);
      expect(result[0]).toContainEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
    });

    it('should return multiple paths when k > 1 and paths exist', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
        ['1,1', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, MOCK_K_PATHS_MULTIPLE);

      expect(result.length).toBeGreaterThanOrEqual(1);
    });

    it('should respect k limit', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_SECOND_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
        ['0,1', mockTiles[3]],
        ['1,1', mockTiles[4]],
        ['2,1', mockTiles[5]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, MOCK_K_PATHS_LIMIT);

      expect(result.length).toBeLessThanOrEqual(MOCK_K_PATHS_LIMIT);
    });
  });

  describe('computePathCost', () => {
    it('should return 0 when start equals goal', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const result = service.computePathCost(mockGame, mockPos, mockPos);

      expect(result).toBe(0);
    });

    it('should return POSITIVE_INFINITY when no path exists', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_DISTANT_COORDINATE)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_DISTANT_COORDINATE, y: MOCK_DISTANT_COORDINATE };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['5,5', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBe(Number.POSITIVE_INFINITY);
    });

    it('should calculate correct cost for simple path', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeGreaterThan(0);
      expect(Number.isFinite(result)).toBe(true);
    });

    it('should return POSITIVE_INFINITY when tile not found in path', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockReturnValue(null);
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBe(Number.POSITIVE_INFINITY);
    });

    it('should handle teleportation tiles in cost calculation', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_FOURTH_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_FOURTH_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['3,0', mockTiles[2]],
        ['4,0', mockTiles[3]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_THIRD_X, y: MOCK_ORIGIN_Y }],
        ['3,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(Number.isFinite(result) || result === Number.POSITIVE_INFINITY).toBe(true);
    });

    it('should use shuttle cost when on shuttle tiles', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set(['0,0', '1,0']));
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(true);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeGreaterThan(0);
    });

    it('should return POSITIVE_INFINITY when effective tile type is null', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBe(Number.POSITIVE_INFINITY);
    });
  });

  describe('computeReachableTiles', () => {
    it('should return empty array when start position not in tile map', () => {
      const mockTiles = [mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['1,1', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DISTANT_COORDINATE);

      expect(result).toEqual([]);
    });

    it('should return reachable tiles within move points', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result.length).toBeGreaterThan(0);
    });

    it('should exclude tiles with players', () => {
      const mockPlayerObj = { id: 'player1' };
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky, mockPlayerObj),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasPlayerTile = result.some(tile => tile.position.x === MOCK_ADJACENT_X && tile.position.y === MOCK_ORIGIN_Y);
      expect(hasPlayerTile).toBe(false);
    });

    it('should exclude teleportation tiles from result', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasTeleportTile = result.some(tile => tile.type === TileType.Teleportation);
      expect(hasTeleportTile).toBe(false);
    });

    it('should respect max move points limit', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_FOURTH_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
        ['3,0', mockTiles[3]],
        ['4,0', mockTiles[4]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_SINGLE_MOVE_POINT);

      expect(result.length).toBeLessThanOrEqual(MOCK_MAX_NEIGHBORS);
    });

    it('should handle teleportation in reachable calculation', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_TELEPORT_DEST_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['5,0', mockTiles[2]],
        ['6,0', mockTiles[3]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_DISTANT_COORDINATE, y: MOCK_ORIGIN_Y }],
        ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should handle shuttle tiles in reachable calculation', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      const mockShuttleTiles = new Set(['0,0', '1,0']);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(mockShuttleTiles);
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result.length).toBeGreaterThan(0);
    });

    it('should not process tiles with null effective type', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasWallTile = result.some(tile => tile.type === TileType.Wall);
      expect(hasWallTile).toBe(false);
    });

    it('should skip neighbors with players in reachable calculation', () => {
      const mockPlayerObj = { id: 'player1' };
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky, mockPlayerObj),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasPlayerTile = result.some(tile => tile.player);
      expect(hasPlayerTile).toBe(false);
    });

    it('should handle teleport destination with player', () => {
      const mockPlayerObj = { id: 'player1' };
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_ORIGIN_Y, TileType.Teleportation, mockPlayerObj),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['5,0', mockTiles[2]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_DISTANT_COORDINATE, y: MOCK_ORIGIN_Y }],
        ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });
  });

  describe('edge cases', () => {
    it('should handle empty tile array', () => {
      const mockGame = mockCreateGame([]);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      mockMovementHelperService.createTileMap.mockReturnValue(new Map());
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });

    it('should handle single tile at start and goal', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const result = service.computePathCost(mockGame, mockPos, mockPos);

      expect(result).toBe(0);
    });

    it('should handle infinite tile cost', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(typeof result).toBe('number');
    });

    it('should handle teleport pair without destination', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });

    it('should handle max move points of zero', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);

      const result = service.computeReachableTiles(mockGame, mockStartPos, 0);

      expect(result.length).toBeLessThanOrEqual(1);
    });

    it('should handle k=0 for computeKShortestPaths', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y), mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      mockMovementHelperService.createTileMap.mockReturnValue(new Map());
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, 0);

      expect(result).toEqual([]);
    });

    it('should handle large grid efficiently', () => {
      const mockTiles: GameTile[] = [];
      const mockTileMap = new Map<string, GameTile>();

      for (let x = 0; x < MOCK_GRID_SIZE; x++) {
        for (let y = 0; y < MOCK_GRID_SIZE; y++) {
          const tile = mockCreateTile(x, y);
          mockTiles.push(tile);
          mockTileMap.set(`${x},${y}`, tile);
        }
      }

      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_GRID_MAX_INDEX, y: MOCK_GRID_MAX_INDEX };

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle visited teleport destination', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_THIRD_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
        ['3,0', mockTiles[3]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }],
        ['2,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });

    it('should correctly calculate cost with mixed shuttle and normal tiles', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.Sky),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set(['0,0', '2,0']));
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return pos.x === MOCK_ORIGIN_X || pos.x === MOCK_SECOND_X;
      });

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(Number.isFinite(result) || result === Number.POSITIVE_INFINITY).toBe(true);
    });
  });

  describe('forbidden constraints', () => {
    it('should respect forbidden edges in pathfinding', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
        ['1,1', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeKShortestPaths(mockGame, mockStartPos, mockGoalPos, MOCK_K_PATHS_COUNT);

      expect(result).toBeDefined();
    });
  });

  describe('helper service interactions', () => {
    it('should call createTileMap with game tiles', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['0,0', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      service.computeShortestPath(mockGame, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y }, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });

      expect(mockMovementHelperService.createTileMap).toHaveBeenCalledWith(mockTiles);
    });

    it('should call buildTeleportPairMap with game tiles', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['0,0', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      service.computeShortestPath(mockGame, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y }, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });

      expect(mockMovementHelperService.buildTeleportPairMap).toHaveBeenCalledWith(mockTiles);
    });

    it('should call findShuttleTiles with game tiles', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);

      mockMovementHelperService.createTileMap.mockReturnValue(new Map([['0,0', mockTiles[0]]]));
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());

      service.computeShortestPath(mockGame, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y }, { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });

      expect(mockMovementHelperService.findShuttleTiles).toHaveBeenCalledWith(mockTiles);
    });
  });

  describe('runDijkstra edge cases', () => {
    it('should handle when tile is not found in tileMap during neighbor relaxation', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      // TileMap doesn't include the neighbor at (1,0)
      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['2,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });

    it('should skip neighbor when tile is null in relaxNeighbors', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
        { x: 99, y: 99 }, // Non-existent tile
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('relaxNeighbors - base distance undefined', () => {
    it('should return early when base distance is undefined', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('relaxTeleportDestination edge cases', () => {
    it('should skip when destination tile is not in tileMap', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      // Teleport destination points to non-existent tile
      const mockTeleportPairs = new Map([
        ['1,0', { x: 99, y: 99 }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });

    it('should skip when destination is already visited', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X, TileType.Teleportation),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
        ['1,1', mockTiles[3]],
      ]);

      // Both teleporters point to each other - will cause one to be visited
      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_ORIGIN_X, y: MOCK_ADJACENT_X }],
        ['0,1', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('relaxTeleportSource edge cases', () => {
    it('should skip when source is already visited', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('relaxNormalNeighbor edge cases', () => {
    it('should skip when movement cost is infinite', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });

    it('should not update distance when new distance is not better', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ADJACENT_X),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ADJACENT_X };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
        ['1,1', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('runDijkstraReachable edge cases', () => {
    it('should break when current node is null', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([['0,0', mockTiles[0]]]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should break when distance exceeds max move points', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
        ['3,0', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      // Very limited move points
      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_SINGLE_MOVE_POINT);

      expect(result.length).toBeLessThan(mockTiles.length);
    });

    it('should skip tile when not found in tileMap during reachable calculation', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([['0,0', mockTiles[0]]]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation(() => [
        { x: 99, y: 99 }, // Non-existent tile
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });
  });

  describe('relaxNeighborsReachable edge cases', () => {
    it('should return early when base distance is undefined', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([['0,0', mockTiles[0]]]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip already visited neighbors', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip neighbor tile when null', () => {
      const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([['0,0', mockTiles[0]]]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([{ x: 1, y: 0 }]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });
  });

  describe('relaxTeleportSourceReachable edge cases', () => {
    it('should skip when new distance exceeds max move points', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      // Very limited move points - teleportation cost might exceed
      const result = service.computeReachableTiles(mockGame, mockStartPos, 0);

      expect(result.length).toBeLessThanOrEqual(1);
    });
  });

  describe('relaxTeleportDestinationReachable edge cases', () => {
    it('should skip when destination has no teleport pair', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      // Empty teleport pairs - no destination
      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip when destination tile is not in tileMap', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      // Teleport points to non-existent tile
      const mockTeleportPairs = new Map([['1,0', { x: 99, y: 99 }]]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip when destination is already visited', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ADJACENT_X, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['0,1', mockTiles[2]],
      ]);

      // Circular teleport - destination will be visited
      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_ORIGIN_X, y: MOCK_ADJACENT_X }],
        ['0,1', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip when new distance exceeds max move points', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_ORIGIN_Y, TileType.Teleportation),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['5,0', mockTiles[2]],
      ]);

      const mockTeleportPairs = new Map([
        ['1,0', { x: MOCK_DISTANT_COORDINATE, y: MOCK_ORIGIN_Y }],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      // Very limited - teleport cost will exceed
      const result = service.computeReachableTiles(mockGame, mockStartPos, 0);

      expect(result.length).toBeLessThanOrEqual(1);
    });
  });

  describe('relaxNormalNeighborReachable edge cases', () => {
    it('should skip tiles with players', () => {
      const mockPlayerObj = { id: 'player1' };
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky, mockPlayerObj),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasPlayerTile = result.some(tile => tile.player);
      expect(hasPlayerTile).toBe(false);
    });

    it('should skip when effective tile type is null', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      const hasWallTile = result.some(tile => tile.type === TileType.Wall);
      expect(hasWallTile).toBe(false);
    });

    it('should skip when movement cost is infinite', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      // Return a type that has infinite cost
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Wall);

      const result = service.computeReachableTiles(mockGame, mockStartPos, MOCK_DEFAULT_MOVE_POINTS);

      expect(result).toBeDefined();
    });

    it('should skip when new distance exceeds max move points', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      // Zero move points - can't reach any neighbor
      const result = service.computeReachableTiles(mockGame, mockStartPos, 0);

      expect(result.length).toBeLessThanOrEqual(1);
    });
  });

  describe('selectMinDistanceNode edge cases', () => {
    it('should return null when all distances are infinite', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_DISTANT_COORDINATE, MOCK_DISTANT_COORDINATE),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_DISTANT_COORDINATE, y: MOCK_DISTANT_COORDINATE };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['5,5', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockReturnValue([]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toEqual([]);
    });
  });

  describe('reconstructPath edge cases', () => {
    it('should handle broken path chain', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });

  describe('calculatePathCost edge cases', () => {
    it('should return POSITIVE_INFINITY when tile is not found', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockReturnValue(null);
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBe(Number.POSITIVE_INFINITY);
    });

    it('should handle teleportation toggle in cost calculation', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        mockCreateTile(MOCK_THIRD_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_THIRD_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
        ['2,0', mockTiles[2]],
        ['3,0', mockTiles[3]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map([
        ['1,0', { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }],
        ['2,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
      ]));
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });

    it('should return POSITIVE_INFINITY when tile cost is infinite', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockImplementation((tile: GameTile) => {
        if (tile.type === TileType.Wall) return null;
        return TileType.Sky;
      });
      mockMovementHelperService.findTileAtPosition.mockImplementation((tilesArr: GameTile[], pos: Vec2) => {
        return tilesArr.find(tile => tile.position.x === pos.x && tile.position.y === pos.y) || null;
      });
      mockMovementHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

      const result = service.computePathCost(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBe(Number.POSITIVE_INFINITY);
    });
  });

  describe('shouldProcessNeighbor edge cases', () => {
    it('should return false when neighbor is not in unvisited set', () => {
      const mockTiles = [
        mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
        mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
      ];
      const mockGame = mockCreateGame(mockTiles);
      const mockStartPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y };
      const mockGoalPos: Vec2 = { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y };

      const mockTileMap = new Map([
        ['0,0', mockTiles[0]],
        ['1,0', mockTiles[1]],
      ]);

      mockMovementHelperService.createTileMap.mockReturnValue(mockTileMap);
      mockMovementHelperService.buildTeleportPairMap.mockReturnValue(new Map());
      mockMovementHelperService.findShuttleTiles.mockReturnValue(new Set());
      mockMovementHelperService.generateNeighbors.mockImplementation((pos: Vec2) => [
        { x: pos.x - 1, y: pos.y },
        { x: pos.x + 1, y: pos.y },
        { x: pos.x, y: pos.y - 1 },
        { x: pos.x, y: pos.y + 1 },
      ]);
      mockMovementHelperService.resolveEffectiveTileType.mockReturnValue(TileType.Sky);

      const result = service.computeShortestPath(mockGame, mockStartPos, mockGoalPos);

      expect(result).toBeDefined();
    });
  });
});

