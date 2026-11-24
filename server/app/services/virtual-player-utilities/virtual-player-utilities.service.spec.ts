/* eslint-disable max-lines */
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { VirtualPlayerMovementService } from '@app/services/virtual-player-movement/virtual-player-movement.service';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { Team } from '@common/enums/team.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { VirtualPlayerUtilitiesService } from './virtual-player-utilities.service';

describe('VirtualPlayerUtilitiesService', () => {
    let service: VirtualPlayerUtilitiesService;
    let mockMovementService: jest.Mocked<VirtualPlayerMovementService>;

    const mockVirtualPlayer: VirtualPlayer = {
        playerId: 'vp1',
        position: { x: 1, y: 1 },
        isActive: true,
        isVirtual: true,
    } as VirtualPlayer;

    const mockEnemy: Player = {
        playerId: 'enemy1',
        position: { x: 3, y: 3 },
        isActive: true,
    } as Player;

    const mockGame: Game = {
        players: [mockVirtualPlayer, mockEnemy],
        board: { tiles: [] },
    } as Game;

    beforeEach(async () => {
        const mockMovement = {
            computePathCost: jest.fn(),
            computeKShortestPaths: jest.fn(),
            simulatePathTraversal: jest.fn(),
            computeShortestPath: jest.fn(),
            computeReachableTiles: jest.fn(),
            checkIsAdjacent: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VirtualPlayerUtilitiesService,
                { provide: VirtualPlayerMovementService, useValue: mockMovement },
            ],
        }).compile();

        service = module.get<VirtualPlayerUtilitiesService>(VirtualPlayerUtilitiesService);
        mockMovementService = module.get(VirtualPlayerMovementService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('idle', () => {
        it('should return idle decision', () => {
            expect(service.idle()).toEqual({ type: VirtualPlayerDecisionType.Idle });
        });
    });

    describe('findActiveEnemies', () => {
        it('should filter active enemies with position excluding virtual player in Classic mode', () => {
            const mockInactive: Player = { playerId: 'p2', isActive: false, position: { x: 4, y: 4 } } as Player;
            const mockNoPos: Player = { playerId: 'p3', isActive: true, position: null } as Player;
            const mockGameMulti: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemy, mockInactive, mockNoPos],
            };

            const result = service.findActiveEnemies(mockGameMulti, mockVirtualPlayer);

            expect(result).toEqual([mockEnemy]);
        });

        it('should filter enemies by team in CTF mode', () => {
            const mockTeammate: Player = { playerId: 'teammate1', isActive: true, position: { x: 3, y: 3 } } as Player;
            const mockGameCtf: Game = {
                ...mockGame,
                gameMode: GameType.Ctf,
                players: [mockVirtualPlayer, mockEnemy, mockTeammate],
                teams: [
                    { name: Team.TeamA, members: [{ playerId: mockVirtualPlayer.playerId }, { playerId: mockTeammate.playerId }] },
                    { name: Team.TeamB, members: [{ playerId: mockEnemy.playerId }] },
                ],
            } as Game;

            const result = service.findActiveEnemies(mockGameCtf, mockVirtualPlayer);

            expect(result).toEqual([mockEnemy]);
            expect(result).not.toContainEqual(mockTeammate);
        });
    });

    describe('findClosestEnemyByCost', () => {
        it('should return null if virtual player has no position', () => {
            const vpNoPosition = { ...mockVirtualPlayer, position: null } as unknown as VirtualPlayer;
            expect(service.findClosestEnemyByCost(mockGame, vpNoPosition)).toBeNull();
        });

        it('should return enemy with lowest finite path cost', () => {
            const mockPathCost1 = 10;
            const mockPathCost2 = 5;
            const mockEnemy2: Player = { playerId: 'e2', position: { x: 5, y: 5 }, isActive: true } as Player;
            const gameWithEnemies: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemy, mockEnemy2],
            };

            mockMovementService.computePathCost.mockReturnValueOnce(mockPathCost1).mockReturnValueOnce(mockPathCost2);

            const result = service.findClosestEnemyByCost(gameWithEnemies, mockVirtualPlayer);

            expect(result).toBe(mockEnemy2);
        });

        it('should return null if all enemies have infinite path cost', () => {
            const gameWithEnemy: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemy],
            };

            mockMovementService.computePathCost.mockReturnValue(Infinity);

            const result = service.findClosestEnemyByCost(gameWithEnemy, mockVirtualPlayer);

            expect(result).toBeNull();
        });

        it('should skip enemies without position and return next closest enemy', () => {
            const mockTick = 5;
            const mockEnemyNoPos: Player = { playerId: 'nopos', position: null, isActive: true } as unknown as Player;
            const mockEnemyWithPos: Player = { playerId: 'withpos', position: { x: 4, y: 4 }, isActive: true } as Player;
            const gameWithMixed: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemyNoPos, mockEnemyWithPos],
            };

            mockMovementService.computePathCost.mockReturnValue(mockTick);

            const result = service.findClosestEnemyByCost(gameWithMixed, mockVirtualPlayer);

            expect(result).toBe(mockEnemyWithPos);
            expect(mockMovementService.computePathCost).toHaveBeenCalledTimes(1);
        });
    });

    describe('moveTowards', () => {
        const mockTargetPos: Vec2 = { x: 5, y: 5 };
        const mockOpts = { maxMoves: 6, hasAction: true, wantsFlagPickup: false };

        it('should skip path candidates that return empty path with no usedAction and try next', () => {
            const mockTargetPos1: Vec2 = { x: 5, y: 5 };
            const mockOpts1 = { maxMoves: 6, hasAction: true, wantsFlagPickup: false };
            const mockPath1: Vec2[] = [{ x: 2, y: 2 }];
            const mockPath2: Vec2[] = [{ x: 3, y: 3 }];

            mockMovementService.computeKShortestPaths.mockReturnValue([mockPath1, mockPath2]);
            mockMovementService.simulatePathTraversal
                .mockReturnValueOnce({
                    path: [],
                    usedAction: false,
                    remainingMoves: 6,
                })
                .mockReturnValueOnce({
                    path: [{ x: 3, y: 3 }],
                    usedAction: false,
                    remainingMoves: 3,
                });

            const result = service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos1, mockOpts1);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
            expect(mockMovementService.simulatePathTraversal).toHaveBeenCalledTimes(2);
        });


        it('should return first viable path from k-shortest paths', () => {
            const mockPath: Vec2[] = [{ x: 2, y: 2 }];
            mockMovementService.computeKShortestPaths.mockReturnValue([mockPath]);
            mockMovementService.simulatePathTraversal.mockReturnValue({
                path: mockPath,
                usedAction: false,
                remainingMoves: 2,
            });

            const result = service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos, mockOpts);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
        });

        it('should use fallback when no candidates work', () => {
            const mockPathCost = 5;
            const mockStartCost = 10;
            const mockFallbackPos: Vec2 = { x: 2, y: 2 };
            mockMovementService.computeKShortestPaths.mockReturnValue([]);
            mockMovementService.computeReachableTiles.mockReturnValue([{ position: mockFallbackPos } as GameTile]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost);
            mockMovementService.computeShortestPath.mockReturnValue([mockFallbackPos]);
            mockMovementService.simulatePathTraversal.mockReturnValue({
                path: [mockFallbackPos],
                usedAction: false,
                remainingMoves: 3,
            });

            const result = service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos, mockOpts);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
        });

        it('should return idle if fallback is same as start or no valid path', () => {
            mockMovementService.computeKShortestPaths.mockReturnValue([]);
            mockMovementService.computeReachableTiles.mockReturnValue([]);

            expect(service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos, mockOpts).type).toBe(VirtualPlayerDecisionType.Idle);
        });

        it('should return idle if fallback path is empty and no door opened', () => {
            const mockPathCost = 5;
            const mockStartCost = 10;
            const mockFallbackPos: Vec2 = { x: 2, y: 2 };
            mockMovementService.computeKShortestPaths.mockReturnValue([]);
            mockMovementService.computeReachableTiles.mockReturnValue([{ position: mockFallbackPos } as GameTile]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost);
            mockMovementService.computeShortestPath.mockReturnValue([mockFallbackPos]);
            mockMovementService.simulatePathTraversal.mockReturnValue({
                path: [],
                usedAction: false,
                remainingMoves: 6,
            });

            const result = service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos, mockOpts);

            expect(result.type).toBe(VirtualPlayerDecisionType.Idle);
        });

        it('should accept door opened even with empty path', () => {
            const mockDoorPos: Vec2 = { x: 2, y: 2 };
            mockMovementService.computeKShortestPaths.mockReturnValue([[mockDoorPos]]);
            mockMovementService.simulatePathTraversal.mockReturnValue({
                path: [],
                doorOpened: mockDoorPos,
                usedAction: true,
                remainingMoves: 6,
            });

            const result = service.moveTowards(mockGame, mockVirtualPlayer, mockTargetPos, mockOpts);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
        });

        it('should pass isOnShuttle from virtualPlayer to simulation config', () => {
            const mockVpOnShuttle: VirtualPlayer = {
                ...mockVirtualPlayer,
                isOnShuttle: true,
            } as VirtualPlayer;
            const mockPath: Vec2[] = [{ x: 2, y: 2 }];
            mockMovementService.computeKShortestPaths.mockReturnValue([mockPath]);
            mockMovementService.simulatePathTraversal.mockReturnValue({
                path: mockPath,
                usedAction: false,
                remainingMoves: 2,
                isOnShuttle: true,
            });

            service.moveTowards(mockGame, mockVpOnShuttle, mockTargetPos, mockOpts);

            expect(mockMovementService.simulatePathTraversal).toHaveBeenCalledWith(
                expect.objectContaining({ isOnShuttle: true }),
            );
        });
    });

    describe('buildMoveActionFromResolution', () => {
        it('preserves a consumed action when the move also picks up the flag', () => {
            const target = { x: 1, y: 0 };
            const result = service.buildMoveActionFromResolution(
                { path: [target], usedAction: true, remainingMoves: 0 },
                { maxMoves: 1, hasAction: true, wantsFlagPickup: true },
                target,
            );

            expect(result.pickUpFlag).toBe(true);
            expect(result.usedAction).toBe(true);
        });

        it('should include pickUpFlag when target reached and wanted', () => {
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockResolved = {
                path: [mockTargetPos],
                usedAction: false,
                remainingMoves: 2,
            };
            const mockOpts = { maxMoves: 6, hasAction: true, wantsFlagPickup: true };

            const result = service.buildMoveActionFromResolution(mockResolved, mockOpts, mockTargetPos);

            expect(result.pickUpFlag).toBe(true);
        });

        it('should not include pickUpFlag when not wanted or not reached', () => {
            const mockResolved = {
                path: [{ x: 4, y: 4 }],
                usedAction: false,
                remainingMoves: 2,
            };
            const mockOpts = { maxMoves: 6, hasAction: true, wantsFlagPickup: false };

            const result = service.buildMoveActionFromResolution(mockResolved, mockOpts, { x: 5, y: 5 });

            expect(result.pickUpFlag).toBeUndefined();
        });

        it('should include all resolved properties in move action', () => {
            const mockRemainingMoves = 4;
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockResolved = {
                path: [{ x: 3, y: 3 }],
                usedAction: true,
                remainingMoves: 4,
                doorOpened: { x: 2, y: 2 },
                doorClosed: { x: 1, y: 1 },
                boardedShuttle: true,
                unboardedShuttle: false,
                isOnShuttle: true,
            };
            const mockOpts = { maxMoves: 6, hasAction: true, wantsFlagPickup: false };

            const result = service.buildMoveActionFromResolution(mockResolved, mockOpts, mockTargetPos);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
            expect(result.path).toEqual(mockResolved.path);
            expect(result.doorOpened).toEqual(mockResolved.doorOpened);
            expect(result.doorClosed).toEqual(mockResolved.doorClosed);
            expect(result.boardedShuttle).toBe(true);
            expect(result.unboardedShuttle).toBe(false);
            expect(result.remainingMoves).toBe(mockRemainingMoves);
            expect(result.usedAction).toBe(true);
            expect(result.isOnShuttle).toBe(true);
        });
    });

    describe('findFlagTile and findFlagCarrier', () => {
        it('should find flag tile or return null', () => {
            const mockFlagPos: Vec2 = { x: 3, y: 3 };
            const mockGameWithFlag: Game = {
                ...mockGame,
                board: { tiles: [{ position: mockFlagPos, items: [{ type: ObjectType.Flag }] } as GameTile] },
            };

            expect(service.findFlagTile(mockGameWithFlag)).toEqual(mockFlagPos);
            expect(service.findFlagTile(mockGame)).toBeNull();
        });

        it('should find flag carrier or return null', () => {
            const mockCarrier = { ...mockEnemy, hasFlag: true };
            const mockGameWithCarrier: Game = { ...mockGame, players: [mockVirtualPlayer, mockCarrier] };

            expect(service.findFlagCarrier(mockGameWithCarrier)).toBe(mockCarrier);
            expect(service.findFlagCarrier(mockGame)).toBeNull();
        });
    });

    describe('findSafestTileAwayFromEnemy', () => {
        it('should maximize distance from enemy', () => {
            const mockStartCost = 10;
            const mockPathCost = 20;
            const mockMaxMoves = 6;
            const mockSafePos: Vec2 = { x: 0, y: 0 };
            const mockVpPos: Vec2 = { x: 1, y: 1 };
            const mockEnemyPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([{ position: mockSafePos } as GameTile]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost);

            const result = service.findSafestTileAwayFromEnemy(mockGame, mockEnemyPos, mockVpPos, mockMaxMoves);

            expect(result).toEqual(mockSafePos);
        });

        it('should stay at current position if no safer tile exists', () => {
            const mockStartCost = 20;
            const mockPathCost = 10;
            const mockMaxMoves = 6;
            const mockSafePos: Vec2 = { x: 0, y: 0 };
            const mockVpPos: Vec2 = { x: 1, y: 1 };
            const mockEnemyPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([{ position: mockSafePos } as GameTile]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost);

            const result = service.findSafestTileAwayFromEnemy(mockGame, mockEnemyPos, mockVpPos, mockMaxMoves);

            expect(result).toEqual(mockVpPos);
        });
    });

    describe('findFallbackTargetTowards', () => {
        it('should find closest reachable tile towards target', () => {
            const mockMaxMoves = 6;
            const mockStartCost = 15;
            const mockPathCost = 7;
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockBestTile: Vec2 = { x: 2, y: 2 };

            mockMovementService.computeReachableTiles.mockReturnValue([
                { position: mockBestTile } as GameTile,
            ]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost);

            const result = service.findFallbackTargetTowards(mockGame, mockStartPos, mockTargetPos, mockMaxMoves);

            expect(result).toEqual(mockBestTile);
        });
    });

    describe('findOptimalReachableTile', () => {
        it('should minimize cost based on strategy', () => {
            const mockMaxMoves = 6;
            const mockStartCost = 8;
            const mockPathCost1 = 10;
            const mockPathCost2 = 5;
            const mockTile1: Vec2 = { x: 2, y: 2 };
            const mockTile2: Vec2 = { x: 3, y: 1 };
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([
                { position: mockTile1 } as GameTile,
                { position: mockTile2 } as GameTile,
            ]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost1)
                .mockReturnValueOnce(mockPathCost2);

            const minimize = service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'minimize');
            expect(minimize).toEqual(mockTile2);
        });

        it('should maximize cost based on strategy', () => {
            const mockMaxMoves = 6;
            const mockStartCost = 8;
            const mockPathCost1 = 10;
            const mockPathCost2 = 5;
            const mockTile1: Vec2 = { x: 2, y: 2 };
            const mockTile2: Vec2 = { x: 3, y: 1 };
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([
                { position: mockTile1 } as GameTile,
                { position: mockTile2 } as GameTile,
            ]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost1)
                .mockReturnValueOnce(mockPathCost2);

            const maximize = service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'maximize');
            expect(maximize).toEqual(mockTile1);
        });

        it('should stay at startPos when maximize finds no better tile', () => {
            const mockMaxMoves = 6;
            const mockStartCost = 15;
            const mockPathCost1 = 10;
            const mockPathCost2 = 5;
            const mockTile1: Vec2 = { x: 2, y: 2 };
            const mockTile2: Vec2 = { x: 3, y: 1 };
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([
                { position: mockTile1 } as GameTile,
                { position: mockTile2 } as GameTile,
            ]);
            mockMovementService.computePathCost
                .mockReturnValueOnce(mockStartCost)
                .mockReturnValueOnce(mockPathCost1)
                .mockReturnValueOnce(mockPathCost2);

            const maximize = service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'maximize');
            expect(maximize).toEqual(mockStartPos);
        });

        it('should handle empty reachable tiles', () => {
            const mockMaxMoves = 6;
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([]);

            expect(service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'minimize')).toEqual(mockStartPos);
            expect(service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'maximize')).toEqual(mockStartPos);
        });

        it('should stay at startPos when all reachable tiles have infinite cost', () => {
            const mockMaxMoves = 6;
            const mockStartPos: Vec2 = { x: 1, y: 1 };
            const mockTargetPos: Vec2 = { x: 5, y: 5 };

            mockMovementService.computeReachableTiles.mockReturnValue([{ position: { x: 2, y: 2 } } as GameTile]);
            mockMovementService.computePathCost.mockReturnValue(Number.POSITIVE_INFINITY);

            expect(service['findOptimalReachableTile'](mockGame, mockStartPos, mockTargetPos, mockMaxMoves, 'minimize')).toEqual(mockStartPos);
        });
    });

    describe('findAdjacentEnemy', () => {
        it('should return null if virtual player has no position', () => {
            const mockVpNoPosition = { ...mockVirtualPlayer, position: null } as unknown as VirtualPlayer;

            const result = service.findAdjacentEnemy(mockGame, mockVpNoPosition);

            expect(result).toBeNull();
        });

        it('should return adjacent enemy when one exists', () => {
            const mockAdjacentEnemy: Player = { playerId: 'adj1', position: { x: 1, y: 2 }, isActive: true } as Player;
            const mockGameWithAdjacent: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockAdjacentEnemy],
            };
            mockMovementService.checkIsAdjacent.mockReturnValue(true);

            const result = service.findAdjacentEnemy(mockGameWithAdjacent, mockVirtualPlayer);

            expect(result).toBe(mockAdjacentEnemy);
            expect(mockMovementService.checkIsAdjacent).toHaveBeenCalledWith(
                mockVirtualPlayer.position,
                mockAdjacentEnemy.position,
            );
        });

        it('should return null when no enemy is adjacent', () => {
            const mockFarEnemy: Player = { playerId: 'far1', position: { x: 5, y: 5 }, isActive: true } as Player;
            const mockGameWithFarEnemy: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockFarEnemy],
            };
            mockMovementService.checkIsAdjacent.mockReturnValue(false);

            const result = service.findAdjacentEnemy(mockGameWithFarEnemy, mockVirtualPlayer);

            expect(result).toBeNull();
        });

        it('should skip enemies without position and check next enemy', () => {
            const mockEnemyNoPos: Player = { playerId: 'nopos', position: null, isActive: true } as unknown as Player;
            const mockAdjacentEnemy: Player = { playerId: 'adj', position: { x: 1, y: 2 }, isActive: true } as Player;
            const mockGameWithMixed: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemyNoPos, mockAdjacentEnemy],
            };
            mockMovementService.checkIsAdjacent.mockReturnValue(true);

            const result = service.findAdjacentEnemy(mockGameWithMixed, mockVirtualPlayer);

            expect(result).toBe(mockAdjacentEnemy);
            expect(mockMovementService.checkIsAdjacent).toHaveBeenCalledTimes(1);
        });
    });

    describe('findEnemyOnPosition', () => {
        it('should return enemy standing on target position', () => {
            const mockTargetPos: Vec2 = { x: 3, y: 3 };
            const mockEnemyOnTarget: Player = { playerId: 'onTarget', position: mockTargetPos, isActive: true } as Player;
            const mockGameWithEnemy: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemyOnTarget],
            };

            const result = service.findEnemyOnPosition(mockGameWithEnemy, mockVirtualPlayer, mockTargetPos);

            expect(result).toBe(mockEnemyOnTarget);
        });

        it('should return null when no enemy is on target position', () => {
            const mockTargetPos: Vec2 = { x: 10, y: 10 };
            const mockGameClassic: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
            };

            const result = service.findEnemyOnPosition(mockGameClassic, mockVirtualPlayer, mockTargetPos);

            expect(result).toBeNull();
        });

        it('should only consider enemies not teammates in CTF mode', () => {
            const mockTargetPos: Vec2 = { x: 3, y: 3 };
            const mockTeammateOnTarget: Player = { playerId: 'teammate', position: mockTargetPos, isActive: true } as Player;
            const mockGameCtf: Game = {
                ...mockGame,
                gameMode: GameType.Ctf,
                players: [mockVirtualPlayer, mockTeammateOnTarget],
                teams: [
                    { name: Team.TeamA, members: [{ playerId: mockVirtualPlayer.playerId }, { playerId: mockTeammateOnTarget.playerId }] },
                ],
            } as Game;

            const result = service.findEnemyOnPosition(mockGameCtf, mockVirtualPlayer, mockTargetPos);

            expect(result).toBeNull();
        });
    });

    describe('findClosestEnemyToPosition', () => {
        it('should return enemy closest to target position by path cost', () => {
            const mockReturnValue1 = 10;
            const mockReturnValue2 = 5;
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockEnemy1: Player = { playerId: 'e1', position: { x: 3, y: 3 }, isActive: true } as Player;
            const mockEnemy2: Player = { playerId: 'e2', position: { x: 4, y: 4 }, isActive: true } as Player;
            const mockGameWithEnemies: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemy1, mockEnemy2],
            };
            mockMovementService.computePathCost.mockReturnValueOnce(mockReturnValue1).mockReturnValueOnce(mockReturnValue2);

            const result = service.findClosestEnemyToPosition(mockGameWithEnemies, mockVirtualPlayer, mockTargetPos);

            expect(result).toBe(mockEnemy2);
        });

        it('should return null when all enemies have infinite path cost', () => {
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockGameClassic: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
            };
            mockMovementService.computePathCost.mockReturnValue(Infinity);

            const result = service.findClosestEnemyToPosition(mockGameClassic, mockVirtualPlayer, mockTargetPos);

            expect(result).toBeNull();
        });

        it('should skip enemies without position and find closest among remaining', () => {
            const mockPathCost = 5;
            const mockTargetPos: Vec2 = { x: 5, y: 5 };
            const mockEnemyNoPos: Player = { playerId: 'nopos', position: null, isActive: true } as unknown as Player;
            const mockEnemyWithPos: Player = { playerId: 'withpos', position: { x: 4, y: 4 }, isActive: true } as Player;
            const gameWithMixed: Game = {
                ...mockGame,
                gameMode: GameType.Classic,
                players: [mockVirtualPlayer, mockEnemyNoPos, mockEnemyWithPos],
            };
            mockMovementService.computePathCost.mockReturnValue(mockPathCost);

            const result = service.findClosestEnemyToPosition(gameWithMixed, mockVirtualPlayer, mockTargetPos);

            expect(result).toBe(mockEnemyWithPos);
            expect(mockMovementService.computePathCost).toHaveBeenCalledTimes(1);
        });
    });

    describe('isAdjacent', () => {
        it('should delegate to movement service checkIsAdjacent', () => {
            const mockPos1: Vec2 = { x: 1, y: 1 };
            const mockPos2: Vec2 = { x: 1, y: 2 };
            mockMovementService.checkIsAdjacent.mockReturnValue(true);

            const result = service.isAdjacent(mockPos1, mockPos2);

            expect(result).toBe(true);
            expect(mockMovementService.checkIsAdjacent).toHaveBeenCalledWith(mockPos1, mockPos2);
        });

        it('should return false for non-adjacent positions', () => {
            const mockPos1: Vec2 = { x: 1, y: 1 };
            const mockPos2: Vec2 = { x: 5, y: 5 };
            mockMovementService.checkIsAdjacent.mockReturnValue(false);

            const result = service.isAdjacent(mockPos1, mockPos2);

            expect(result).toBe(false);
        });
    });

    describe('createCombatDecision', () => {
        it('should create combat decision with attacker and defender', () => {
            const mockAttacker = mockVirtualPlayer;
            const mockDefender = mockEnemy;

            const result = service.createCombatDecision(mockAttacker, mockDefender);

            expect(result).toEqual({
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: mockAttacker,
                defender: mockDefender,
            });
        });
    });
});
