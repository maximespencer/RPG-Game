/* eslint-disable max-lines */
import { SHUTTLE_MOVEMENT_COST } from '@app/constants/shuttle-cost.const';
import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';
import { SimulationConfig } from '@app/interfaces/virtual-player/simulation-config.interface';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { BONUS_VALUE } from '@common/constants/combat.consts';
import { TILES_COST } from '@common/constants/tile-cost-consts';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { MovementSimulationService } from './movement-simulation.service';

describe('MovementSimulationService', () => {
  let service: MovementSimulationService;
  let mockHelperService: jest.Mocked<Partial<MovementHelperService>>;

  const MOCK_ORIGIN_X = 0;
  const MOCK_ORIGIN_Y = 0;
  const MOCK_ADJACENT_X = 1;
  const MOCK_SECOND_X = 2;
  const MOCK_TELEPORT_DEST_X = 5;
  const MOCK_TELEPORT_NEIGHBOR_X = 6;
  const MOCK_DEFAULT_MOVE_POINTS = 6;
  const MOCK_HIGH_MOVE_POINTS = 10;
  const MOCK_LOW_MOVE_POINTS = 1;
  const MOCK_ZERO_MOVE_POINTS = 0;
  const MOCK_REMAINING_AFTER_EMPTY_PATH = 6;
  const MOCK_NEGATIVE_REMAINING = -1;
  const MOCK_TWO_STEPS = 2;

  const mockCreateTile = (x: number, y: number, type: TileType = TileType.Sky, player?: object): GameTile =>
    ({
      position: { x, y },
      type,
      player: player as Player,
    }) as GameTile;

  const mockCreateGame = (mockTiles: GameTile[], mockCurrPlayerPos: Vec2 = { x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y }): Game =>
    ({
      board: { tiles: mockTiles },
      currPlayer: { position: mockCurrPlayerPos },
    }) as Game;

  const mockCreateConfig = (
    mockGame: Game,
    mockFullPath: Vec2[],
    mockMaxMovePoints: number = BONUS_VALUE,
    mockHasAction: boolean = true,
    mockIsOnShuttle: boolean = false,
    mockGoal: VirtualPlayerMainMoveGoal = VirtualPlayerMainMoveGoal.Attack,
    // To create mock configuration quickly
    // eslint-disable-next-line max-params
  ): SimulationConfig => ({
    game: mockGame,
    fullPath: mockFullPath,
    maxMovePoints: mockMaxMovePoints,
    hasAction: mockHasAction,
    isOnShuttle: mockIsOnShuttle,
    goal: mockGoal,
  });

  beforeEach(async () => {
    mockHelperService = {
      findTileAtPosition: jest.fn(),
      buildTeleportPairMap: jest.fn(),
      composePositionKey: jest.fn(),
      hasSkyTileWithShuttle: jest.fn(),
    };

    mockHelperService.composePositionKey.mockImplementation((pos: Vec2) => `${pos.x},${pos.y}`);
    mockHelperService.buildTeleportPairMap.mockReturnValue(new Map());
    mockHelperService.hasSkyTileWithShuttle.mockReturnValue(false);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MovementSimulationService,
        { provide: MovementHelperService, useValue: mockHelperService },
      ],
    }).compile();

    service = module.get<MovementSimulationService>(MovementSimulationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('simulate', () => {
    describe('basic movement', () => {
      it('should return empty path when fullPath is empty', () => {
        const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y)];
        const mockGame = mockCreateGame(mockTiles);
        const mockConfig = mockCreateConfig(mockGame, []);

        mockHelperService.findTileAtPosition.mockReturnValue(mockTiles[0]);

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
        expect(result.usedAction).toBe(false);
        expect(result.remainingMoves).toBe(MOCK_REMAINING_AFTER_EMPTY_PATH);
      });

      it('should move through simple path', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual(mockFullPath);
        expect(result.remainingMoves).toBe(MOCK_REMAINING_AFTER_EMPTY_PATH - MOCK_TWO_STEPS * TILES_COST[TileType.Sky]);
      });

      it('should stop when not enough move points', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_LOW_MOVE_POINTS);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path.length).toBeLessThan(mockFullPath.length);
      });

      it('should stop when tile is occupied by player', () => {
        const mockPlayerObj = { id: 'player1' };
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky, mockPlayerObj),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });
    });

    describe('door handling', () => {
      it('should open closed door when has action', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.doorOpened).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
        expect(result.path).toContainEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
      });

      it('should not open closed door when no action available', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(false);
        expect(result.doorOpened).toBeUndefined();
        expect(result.path).toEqual([]);
      });

      it('should close door when fleeing and on opened door at start', () => {
        const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.OpenedDoor)];
        const mockGame = mockCreateGame(mockTiles);
        const mockConfig = mockCreateConfig(mockGame, [], MOCK_DEFAULT_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockReturnValue(mockTiles[0]);

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.doorClosed).toEqual({ x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });
      });

      it('should close door when fleeing and passing through opened door', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.OpenedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.doorClosed).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
      });

      it('should not close door when not fleeing', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.OpenedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Attack);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.doorClosed).toBeUndefined();
      });

      it('should not close door if already opened one', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.OpenedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.doorOpened).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
        expect(result.doorClosed).toBeUndefined();
      });

      it('should not open door if already closed one', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.OpenedDoor),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.doorClosed).toEqual({ x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });
        expect(result.doorOpened).toBeUndefined();
        expect(result.path).toEqual([]);
      });
    });

    describe('shuttle handling', () => {
      it('should board shuttle when stepping on sky tile with shuttle', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );
        mockHelperService.hasSkyTileWithShuttle.mockReturnValue(true);

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.boardedShuttle).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
        expect(result.isOnShuttle).toBe(true);
      });

      it('should not board shuttle when no action available', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, false, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );
        mockHelperService.hasSkyTileWithShuttle.mockReturnValue(true);

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(false);
        expect(result.boardedShuttle).toBeUndefined();
        expect(result.isOnShuttle).toBe(false);
      });

      it('should use shuttle movement cost when on shuttle and moving to sky tile', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.remainingMoves).toBe(MOCK_DEFAULT_MOVE_POINTS - SHUTTLE_MOVEMENT_COST);
        expect(result.isOnShuttle).toBe(true);
      });

      it('should unboard shuttle when stepping off sky tile', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Ice),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.unboardedShuttle).toEqual({ x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });
        expect(result.isOnShuttle).toBe(false);
      });

      it('should not unboard shuttle when no action available', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Ice),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, false, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
        expect(result.isOnShuttle).toBe(true);
      });

      it('should stop when trying to unboard onto closed door', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, true, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.path).toEqual([]);
        expect(result.remainingMoves).toBe(MOCK_NEGATIVE_REMAINING);
      });
    });

    describe('teleportation handling', () => {
      it('should handle teleportation sequence correctly', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_DEST_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_NEIGHBOR_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [
          { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y },
          { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y },
          { x: MOCK_TELEPORT_NEIGHBOR_X, y: MOCK_ORIGIN_Y },
        ];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false);

        const mockTeleportPairs = new Map([
          ['1,0', { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }],
          ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
        ]);
        mockHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toContainEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
        expect(result.path).toContainEqual({ x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y });
      });

      it('should stop on teleportation tile when not in valid sequence', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });

      it('should unboard shuttle before teleporting', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_DEST_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, true);

        const mockTeleportPairs = new Map([
          ['1,0', { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }],
          ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
        ]);
        mockHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.usedAction).toBe(true);
        expect(result.unboardedShuttle).toEqual({ x: MOCK_ORIGIN_X, y: MOCK_ORIGIN_Y });
      });

      it('should stop teleportation when no action to unboard shuttle', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_DEST_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, false, true);

        const mockTeleportPairs = new Map([
          ['1,0', { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }],
          ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
        ]);
        mockHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });
    });

    describe('edge cases', () => {
      it('should handle path with single step', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }]);
      });

      it('should handle zero max move points', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_ZERO_MOVE_POINTS);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
        expect(result.remainingMoves).toBe(MOCK_ZERO_MOVE_POINTS);
      });

      it('should preserve remaining moves after simulation', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.remainingMoves).toBe(MOCK_HIGH_MOVE_POINTS - TILES_COST[TileType.Sky]);
      });

      it('should handle consecutive sky tiles while on shuttle', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.Sky),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.remainingMoves).toBe(MOCK_HIGH_MOVE_POINTS - MOCK_TWO_STEPS * SHUTTLE_MOVEMENT_COST);
        expect(result.isOnShuttle).toBe(true);
      });

      it('should not close door at start if not fleeing', () => {
        const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.OpenedDoor)];
        const mockGame = mockCreateGame(mockTiles);
        const mockConfig = mockCreateConfig(mockGame, [], MOCK_DEFAULT_MOVE_POINTS, true, false, VirtualPlayerMainMoveGoal.Attack);

        mockHelperService.findTileAtPosition.mockReturnValue(mockTiles[0]);

        const result = service.simulate(mockConfig);

        expect(result.doorClosed).toBeUndefined();
      });

      it('should not close door at start if no action', () => {
        const mockTiles = [mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y, TileType.OpenedDoor)];
        const mockGame = mockCreateGame(mockTiles);
        const mockConfig = mockCreateConfig(mockGame, [], MOCK_DEFAULT_MOVE_POINTS, false, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockReturnValue(mockTiles[0]);

        const result = service.simulate(mockConfig);

        expect(result.doorClosed).toBeUndefined();
      });

      it('should handle action already used scenario', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.ClosedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.doorOpened).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
        expect(result.path.length).toBe(1);
      });

      it('should stop fleeing at opened door when no action', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.OpenedDoor),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_DEFAULT_MOVE_POINTS, false, false, VirtualPlayerMainMoveGoal.Flee);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });

      it('should track boarding status correctly', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Sky),
          mockCreateTile(MOCK_SECOND_X, MOCK_ORIGIN_Y, TileType.Sky),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }, { x: MOCK_SECOND_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );
        mockHelperService.hasSkyTileWithShuttle.mockReturnValue(true);

        const result = service.simulate(mockConfig);

        expect(result.boardedShuttle).toEqual({ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y });
      });

      it('should handle teleportation as normal step when not valid sequence', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });

      it('should handle just teleported state correctly', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_DEST_X, MOCK_ORIGIN_Y, TileType.Teleportation),
          mockCreateTile(MOCK_TELEPORT_NEIGHBOR_X, MOCK_ORIGIN_Y),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [
          { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y },
          { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y },
          { x: MOCK_TELEPORT_NEIGHBOR_X, y: MOCK_ORIGIN_Y },
        ];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS, true, false);

        const mockTeleportPairs = new Map([
          ['1,0', { x: MOCK_TELEPORT_DEST_X, y: MOCK_ORIGIN_Y }],
          ['5,0', { x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }],
        ]);
        mockHelperService.buildTeleportPairMap.mockReturnValue(mockTeleportPairs);
        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toContainEqual({ x: MOCK_TELEPORT_NEIGHBOR_X, y: MOCK_ORIGIN_Y });
      });
    });

    describe('movement cost calculation', () => {
      it('should apply correct cost for different tile types', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Ice),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.remainingMoves).toBe(MOCK_HIGH_MOVE_POINTS - TILES_COST[TileType.Ice]);
      });

      it('should handle non-finite tile cost', () => {
        const mockTiles = [
          mockCreateTile(MOCK_ORIGIN_X, MOCK_ORIGIN_Y),
          mockCreateTile(MOCK_ADJACENT_X, MOCK_ORIGIN_Y, TileType.Wall),
        ];
        const mockGame = mockCreateGame(mockTiles);
        const mockFullPath: Vec2[] = [{ x: MOCK_ADJACENT_X, y: MOCK_ORIGIN_Y }];
        const mockConfig = mockCreateConfig(mockGame, mockFullPath, MOCK_HIGH_MOVE_POINTS);

        mockHelperService.findTileAtPosition.mockImplementation((tilesArr, pos) =>
          tilesArr.find((tile: GameTile) => tile.position.x === pos.x && tile.position.y === pos.y),
        );

        const result = service.simulate(mockConfig);

        expect(result.path).toEqual([]);
      });
    });
  });
});