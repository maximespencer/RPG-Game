import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';
import { MovementResolution } from '@app/interfaces/virtual-player/movement-resolution.interface';
import { SimulationConfig } from '@app/interfaces/virtual-player/simulation-config.interface';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { MovementSimulationService } from '@app/services/virtual-player-services/movement-simulation/movement-simulation.service';
import { PathFinderService } from '@app/services/virtual-player-services/path-finder/path-finder.service';
import { mockGameSinglePlayer } from '@app/test-utils/game-mocks.test-utils';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Test, TestingModule } from '@nestjs/testing';
import { VirtualPlayerMovementService } from './virtual-player-movement.service';

describe('VirtualPlayerMovementService', () => {
    let service: VirtualPlayerMovementService;
    let pathfindingService: jest.Mocked<PathFinderService>;
    let simulatorService: jest.Mocked<MovementSimulationService>;
    let helperService: jest.Mocked<MovementHelperService>;

    const mockStartPos: Vec2 = { x: 0, y: 0 };
    const mockGoalPos: Vec2 = { x: 5, y: 5 };

    beforeEach(async () => {
        const mockPathfindingService = {
            computeShortestPath: jest.fn(),
            computeKShortestPaths: jest.fn(),
            computePathCost: jest.fn(),
            computeReachableTiles: jest.fn(),
        };

        const mockSimulatorService = {
            simulate: jest.fn(),
        };

        const mockHelperService = {
            calculateManhattanDistance: jest.fn(),
            checkIsAdjacent: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VirtualPlayerMovementService,
                {
                    provide: PathFinderService,
                    useValue: mockPathfindingService,
                },
                {
                    provide: MovementSimulationService,
                    useValue: mockSimulatorService,
                },
                {
                    provide: MovementHelperService,
                    useValue: mockHelperService,
                },
            ],
        }).compile();

        service = module.get<VirtualPlayerMovementService>(VirtualPlayerMovementService);
        pathfindingService = module.get(PathFinderService);
        simulatorService = module.get(MovementSimulationService);
        helperService = module.get(MovementHelperService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('computeShortestPath', () => {
        it('should call pathfinding service with correct parameters', () => {
            const game = mockGameSinglePlayer();
            const mockPath: Vec2[] = [
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 2, y: 0 },
            ];
            pathfindingService.computeShortestPath.mockReturnValue(mockPath);

            const result = service.computeShortestPath(game, mockStartPos, mockGoalPos);

            expect(pathfindingService.computeShortestPath).toHaveBeenCalledWith(
                game,
                mockStartPos,
                mockGoalPos
            );
            expect(result).toBe(mockPath);
        });

    });

    describe('computeKShortestPaths', () => {
        it('should call pathfinding service with correct parameters', () => {
            const game = mockGameSinglePlayer();
            const mockPaths: Vec2[][] = [[{ x: 0, y: 0 }, { x: 1, y: 0 }]];
            pathfindingService.computeKShortestPaths.mockReturnValue(mockPaths);

            const result = service.computeKShortestPaths(game, mockStartPos, mockGoalPos, 1);

            expect(pathfindingService.computeKShortestPaths).toHaveBeenCalledWith(
                game,
                mockStartPos,
                mockGoalPos,
                1
            );
            expect(result).toBe(mockPaths);
        });
    });

    describe('computePathCost', () => {
        it('should call pathfinding service with correct parameters', () => {
            const game = mockGameSinglePlayer();
            const mockCost = 10;
            pathfindingService.computePathCost.mockReturnValue(mockCost);

            const result = service.computePathCost(game, mockStartPos, mockGoalPos);

            expect(pathfindingService.computePathCost).toHaveBeenCalledWith(
                game,
                mockStartPos,
                mockGoalPos
            );
            expect(result).toBe(mockCost);
        });
    });

    describe('simulatePathTraversal', () => {
        it('should call simulator service with correct config', () => {
            const game = mockGameSinglePlayer();
            const mockConfig: SimulationConfig = {
                game,
                fullPath: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
                maxMovePoints: 10,
                hasAction: false,
                goal: VirtualPlayerMainMoveGoal.Flee,
                isOnShuttle: false,
            };
            const mockResult = {} as MovementResolution;
            simulatorService.simulate.mockReturnValue(mockResult);

            const result = service.simulatePathTraversal(mockConfig);

            expect(simulatorService.simulate).toHaveBeenCalledWith(mockConfig);
            expect(result).toBe(mockResult);
        });
    });

    describe('computeReachableTiles', () => {
        it('should call pathfinding service with correct parameters', () => {
            const game = mockGameSinglePlayer();
            const mockTiles: GameTile[] = [
                { position: { x: 0, y: 0 } } as GameTile,
                { position: { x: 1, y: 0 } } as GameTile,
            ];
            pathfindingService.computeReachableTiles.mockReturnValue(mockTiles);
            const maxMovePoints = 5;
            const result = service.computeReachableTiles(game, mockStartPos, maxMovePoints);

            expect(pathfindingService.computeReachableTiles).toHaveBeenCalledWith(
                game,
                mockStartPos,
                maxMovePoints,
            );
            expect(result).toBe(mockTiles);
        });
    });

    describe('checkIsAdjacent', () => {
        it('should call helper service with correct parameters', () => {
            const pos1: Vec2 = { x: 5, y: 5 };
            const pos2: Vec2 = { x: 6, y: 5 };
            helperService.checkIsAdjacent.mockReturnValue(true);

            const result = service.checkIsAdjacent(pos1, pos2);

            expect(helperService.checkIsAdjacent).toHaveBeenCalledWith(pos1, pos2);
            expect(result).toBe(true);
        });
    });
});