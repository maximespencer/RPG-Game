/* eslint-disable max-lines */

// Max-lines disabled to test correctly cases
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { CombatDecision } from '@app/interfaces/virtual-player/combat-decision.interface';
import { MoveDecision } from '@app/interfaces/virtual-player/move-decision.interface';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { VirtualPlayerTurnService } from '@app/services/virtual-player-turn/virtual-player-turn.service';
import { mockGameSinglePlayer as mockBaseGame } from '@app/test-utils/game-mocks.test-utils';
import { ProfileType } from '@common/enums/profile-type.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Team } from '@common/enums/team.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'socket.io';
import { VirtualPlayerGateway } from './virtual-player.gateway';

describe('VirtualPlayerGateway', () => {
    let gateway: VirtualPlayerGateway;
    let roomsService: jest.Mocked<RoomsService>;
    let virtualPlayerTurnService: jest.Mocked<VirtualPlayerTurnService>;
    let eventEmitter: jest.Mocked<EventEmitter2>;
    let mockServer: jest.Mocked<Partial<Server>>;

    const mockVirtualPlayer: VirtualPlayer = {
        playerId: 'vp-1',
        position: { x: 0, y: 0 },
        movesLeft: 10,
        hasAction: true,
        isOnShuttle: false,
        hasFlag: false,
        profile: ProfileType.Defensive,
    } as VirtualPlayer;

    const mockRoomId = 'room-123';

    const mockGameSinglePlayer = () => {
        const game = mockBaseGame();
        game.currPlayer = { ...mockVirtualPlayer };
        roomsService.findGameByRoomId.mockReturnValue(game);
        return game;
    };

    /**
     * Any used to allow overriding of parameters to have more flexibility 
     * in the construction of the object via method and add only whatever fields 
     * are necessary
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any    
    const createMoveDecision = (overrides?: any) => ({
        type: VirtualPlayerDecisionType.Move,
        path: [],
        doorOpened: undefined,
        doorClosed: undefined,
        boardedShuttle: undefined,
        unboardedShuttle: undefined,
        pickUpFlag: undefined,
        isOnShuttle: undefined,
        usedAction: undefined,
        remainingMoves: 0,
        ...overrides,
    });

    beforeEach(async () => {
        mockServer = {
            to: jest.fn().mockReturnThis(),
            emit: jest.fn(),
        };

        const mockRoomsService = {
            findGameByRoomId: jest.fn(),
            deleteGame: jest.fn(),
        };

        const mockSpeedPoints = 10;

        const mockVirtualPlayerTurnService = {
            applyDecisionDelay: jest.fn().mockResolvedValue(undefined),
            applyPostCombatDelay: jest.fn().mockResolvedValue(undefined),
            applyMoveStepDelay: jest.fn().mockResolvedValue(undefined),
            applyAfterActionDelay: jest.fn().mockResolvedValue(undefined),
            applyDoorDelay: jest.fn().mockResolvedValue(undefined),
            initializeTurn: jest.fn().mockReturnValue(mockSpeedPoints),
            shouldContinueTurn: jest.fn(),
            decideNextAction: jest.fn(),
            executeStep: jest.fn(),
            checkCtfVictory: jest.fn().mockReturnValue(false),
            pickUpFlag: jest.fn().mockReturnValue(false),
            toggleDoor: jest.fn(),
        };

        const mockEventEmitter = {
            emit: jest.fn(),
        };

        const mockUserStatisticsService = {
            completeGame: jest.fn().mockResolvedValue(undefined),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VirtualPlayerGateway,
                {
                    provide: RoomsService,
                    useValue: mockRoomsService,
                },
                {
                    provide: VirtualPlayerTurnService,
                    useValue: mockVirtualPlayerTurnService,
                },
                {
                    provide: EventEmitter2,
                    useValue: mockEventEmitter,
                },
                {
                    provide: UserStatisticsService,
                    useValue: mockUserStatisticsService,
                },
            ],
        }).compile();

        gateway = module.get<VirtualPlayerGateway>(VirtualPlayerGateway);
        roomsService = module.get(RoomsService);
        virtualPlayerTurnService = module.get(VirtualPlayerTurnService);
        eventEmitter = module.get(EventEmitter2);

        gateway.server = mockServer as unknown as Server;
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('handleVirtualPlayerTurn', () => {
        it('should initialize turn and execute turn loop', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };

            virtualPlayerTurnService.shouldContinueTurn.mockReturnValueOnce(true).mockReturnValueOnce(false);
            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.Idle,
            });

            await gateway.handleVirtualPlayerTurn({ roomId: mockRoomId, game, virtualPlayer });

            expect(virtualPlayerTurnService.applyDecisionDelay).toHaveBeenCalled();
            expect(virtualPlayerTurnService.initializeTurn).toHaveBeenCalledWith(virtualPlayer);
            expect(virtualPlayer.hasAction).toBe(true);
            expect(mockServer.to).toHaveBeenCalledWith(mockRoomId);
            expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.PlayersUpdated, game.players);
            expect(eventEmitter.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, {
                roomId: mockRoomId,
                playerId: virtualPlayer.playerId,
            });
        });

        it('should not emit end turn when turn loop returns false', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };
            const defender = { playerId: 'p-1' } as Player;

            virtualPlayerTurnService.shouldContinueTurn.mockReturnValue(true);
            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: virtualPlayer,
                defender,
            } as CombatDecision);

            await gateway.handleVirtualPlayerTurn({ roomId: mockRoomId, game, virtualPlayer });

            expect(eventEmitter.emit).toHaveBeenCalledWith(
                CombatEvents.StartVirtualPlayerCombat,
                expect.any(Object)
            );
            expect(eventEmitter.emit).not.toHaveBeenCalledWith(TurnEvents.EndTurn, expect.any(Object));
        });
    });

    describe('handleVirtualPlayerCombatEnded', () => {
        it('should execute post-combat movement and emit end turn', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 5 };
            game.currPlayer = virtualPlayer;

            roomsService.findGameByRoomId.mockReturnValue(game);
            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.Idle,
            });

            await gateway.handleVirtualPlayerCombatEnded({ roomId: mockRoomId });

            expect(roomsService.findGameByRoomId).toHaveBeenCalledWith(mockRoomId);
            expect(virtualPlayerTurnService.applyPostCombatDelay).toHaveBeenCalled();
            expect(eventEmitter.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, {
                roomId: mockRoomId,
                playerId: virtualPlayer.playerId,
            });
        });

        it('should return early if game not found', async () => {
            roomsService.findGameByRoomId.mockReturnValue(undefined);

            await gateway.handleVirtualPlayerCombatEnded({ roomId: mockRoomId });

            expect(virtualPlayerTurnService.applyPostCombatDelay).not.toHaveBeenCalled();
            expect(eventEmitter.emit).not.toHaveBeenCalled();
        });
    });

    describe('handleVirtualPlayerCombatLost', () => {
        it('should emit end turn event', () => {
            gateway.handleVirtualPlayerCombatLost({ roomId: mockRoomId });

            expect(eventEmitter.emit).toHaveBeenCalledWith(TurnEvents.EndTurn, {
                roomId: mockRoomId,
                playerId: undefined,
            });
        });
    });

    describe('executeTurnLoop', () => {
        it('should handle idle decision and break loop', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };

            virtualPlayerTurnService.shouldContinueTurn.mockReturnValue(true);
            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.Idle,
            });

            const result = await gateway['executeTurnLoop'](mockRoomId, game, virtualPlayer);

            expect(result).toBe(true);
            expect(virtualPlayerTurnService.decideNextAction).toHaveBeenCalledWith(
                game,
                virtualPlayer,
                true
            );
        });

        it('should handle combat decision and return false', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };
            const defender = { playerId: 'p-1' } as Player;

            virtualPlayerTurnService.shouldContinueTurn.mockReturnValue(true);
            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: virtualPlayer,
                defender,
            } as CombatDecision);

            const result = await gateway['executeTurnLoop'](mockRoomId, game, virtualPlayer);

            expect(result).toBe(false);
            expect(virtualPlayerTurnService.applyAfterActionDelay).toHaveBeenCalled();
        });

        it('should handle move decision and continue or break', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 5 };

            let callCount = 0;
            virtualPlayerTurnService.shouldContinueTurn.mockImplementation(() => {
                callCount++;
                return callCount <= 2;
            });

            virtualPlayerTurnService.decideNextAction
                .mockReturnValueOnce(createMoveDecision({
                    path: [{ x: 1, y: 0 }],
                    usedAction: false,
                    remainingMoves: 4,
                }))
                .mockReturnValueOnce({
                    type: VirtualPlayerDecisionType.Idle,
                });

            const result = await gateway['executeTurnLoop'](mockRoomId, game, virtualPlayer);

            expect(result).toBe(true);
            expect(virtualPlayerTurnService.decideNextAction).toHaveBeenCalledTimes(2);
        });

        it('should update hasAction based on decision', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };

            virtualPlayerTurnService.shouldContinueTurn.mockReturnValueOnce(true).mockReturnValueOnce(false);
            virtualPlayerTurnService.decideNextAction.mockReturnValue(createMoveDecision({
                path: [{ x: 1, y: 0 }],
                usedAction: true,
                remainingMoves: 5,
            }));

            await gateway['executeTurnLoop'](mockRoomId, game, virtualPlayer);

            expect(virtualPlayer.hasAction).toBe(false);
        });
    });

    describe('executePostCombatMovement', () => {
        it('should execute moves until movesLeft is 0', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 2 };

            virtualPlayerTurnService.decideNextAction
                .mockReturnValueOnce(createMoveDecision({
                    path: [{ x: 1, y: 0 }],
                    usedAction: false,
                    remainingMoves: 0,
                }))
                .mockReturnValueOnce({
                    type: VirtualPlayerDecisionType.Idle,
                });

            virtualPlayer.movesLeft = 1;

            await gateway['executePostCombatMovement'](mockRoomId, game, virtualPlayer);

            expect(virtualPlayerTurnService.decideNextAction).toHaveBeenCalledWith(game, virtualPlayer, false);
        });

        it('should break on idle decision', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 10 };

            virtualPlayerTurnService.decideNextAction.mockReturnValue({
                type: VirtualPlayerDecisionType.Idle,
            });

            await gateway['executePostCombatMovement'](mockRoomId, game, virtualPlayer);

            expect(virtualPlayerTurnService.decideNextAction).toHaveBeenCalledTimes(1);
        });

        it('should break if path is empty after move', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 10 };

            virtualPlayerTurnService.decideNextAction.mockReturnValue(createMoveDecision({
                path: [],
                usedAction: false,
                remainingMoves: 5,
            }));

            await gateway['executePostCombatMovement'](mockRoomId, game, virtualPlayer);

            expect(virtualPlayerTurnService.decideNextAction).toHaveBeenCalledTimes(1);
        });
    });

    describe('executeMovement', () => {
        it('should process movement path and emit board updates', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };
            const moveDecision = createMoveDecision({
                path: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
                usedAction: false,
                remainingMoves: 8,
            });

            const result = await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.executeStep).toHaveBeenCalledTimes(2);
            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.BoardUpdated, game.board);
            expect(result).toBe(true);
        });

        it('should handle unboarding shuttle before movement', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: true, position: { x: 0, y: 0 } };
            const moveDecision = createMoveDecision({
                path: [{ x: 1, y: 0 }],
                usedAction: false,
                remainingMoves: 9,
                unboardedShuttle: { x: 0, y: 0 },
            });

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayer.isOnShuttle).toBe(false);
        });

        it('should stop movement if tile not found', async () => {
            const game = mockGameSinglePlayer();
            game.board.tiles = [];
            const virtualPlayer = { ...mockVirtualPlayer };
            const moveDecision = createMoveDecision({
                path: [{ x: 999, y: 999 }],
                usedAction: false,
                remainingMoves: 9,
            });

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.executeStep).not.toHaveBeenCalled();
        });

        it('should handle door opening during movement', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };
            const doorPos = { x: 1, y: 0 };
            const moveDecision = createMoveDecision({
                path: [doorPos],
                usedAction: false,
                remainingMoves: 9,
                doorOpened: doorPos,
            });

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.toggleDoor).toHaveBeenCalledWith(game, doorPos);
            expect(virtualPlayerTurnService.applyDoorDelay).toHaveBeenCalled();
        });

        it('should handle door closing after movement', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, position: { x: 0, y: 0 } };
            const doorPos = { x: 0, y: 0 };
            const moveDecision = createMoveDecision({
                path: [doorPos, { x: 1, y: 0 }],
                usedAction: false,
                remainingMoves: 8,
                doorClosed: doorPos,
            });

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.toggleDoor).toHaveBeenCalledWith(game, doorPos);
        });

        it('should handle flag pickup at final position', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer };
            const finalPos = { x: 2, y: 0 };
            const moveDecision = createMoveDecision({
                path: [{ x: 1, y: 0 }, finalPos],
                usedAction: false,
                remainingMoves: 8,
                pickUpFlag: true,
            });

            virtualPlayerTurnService.pickUpFlag.mockReturnValue(true);

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.pickUpFlag).toHaveBeenCalledWith(game, virtualPlayer, finalPos);
            expect(eventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.FlagHolder,
                game.roomId,
                virtualPlayer.playerId
            );
        });

        it('should handle boarding shuttle during movement', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: false };
            const shuttlePos = { x: 1, y: 0 };
            const moveDecision = createMoveDecision({
                path: [shuttlePos],
                usedAction: false,
                remainingMoves: 9,
                boardedShuttle: shuttlePos,
            });

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayer.isOnShuttle).toBe(true);
        });

        it('should check for CTF victory after each step', async () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, hasFlag: true };
            game.teams = [{ name: Team.TeamA, members: [virtualPlayer, game.players[0]] }];
            const moveDecision = createMoveDecision({
                path: [{ x: 1, y: 0 }],
                usedAction: false,
                remainingMoves: 9,
            });

            virtualPlayerTurnService.checkCtfVictory.mockReturnValue(true);

            await gateway['executeMovement']({
                roomId: mockRoomId,
                game,
                virtualPlayer,
                moveDecision,
                hasAction: true,
            });

            expect(virtualPlayerTurnService.checkCtfVictory).toHaveBeenCalledWith(game, virtualPlayer);
            expect(gateway['userStatisticsService'].completeGame).toHaveBeenCalledWith(game, [virtualPlayer.playerId, game.players[0].playerId]);
            expect(mockServer.emit).toHaveBeenCalledWith('gameOverCTF', virtualPlayer);
            expect(roomsService.deleteGame).toHaveBeenCalledWith(mockRoomId);
            // The end-of-game duration stops at the win (3.5.5.2).
            expect(eventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.GameEndedTime, mockRoomId, expect.any(Date));
        });
    });

    describe('handleBoardShuttle', () => {
        it('should set isOnShuttle to true and return false when not on shuttle', () => {
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: false };

            const result = gateway['handleBoardShuttle'](virtualPlayer);

            expect(virtualPlayer.isOnShuttle).toBe(true);
            expect(result).toBe(false);
        });

        it('should keep isOnShuttle true and return true when already on shuttle', () => {
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: true };

            const result = gateway['handleBoardShuttle'](virtualPlayer);

            expect(virtualPlayer.isOnShuttle).toBe(true);
            expect(result).toBe(true);
        });
    });

    describe('handleUnboardShuttle', () => {
        it('should set isOnShuttle to false and return true when on shuttle', () => {
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: true };

            const result = gateway['handleUnboardShuttle'](virtualPlayer);

            expect(virtualPlayer.isOnShuttle).toBe(false);
            expect(result).toBe(true);
        });

        it('should keep isOnShuttle false and return false when not on shuttle', () => {
            const virtualPlayer = { ...mockVirtualPlayer, isOnShuttle: false };

            const result = gateway['handleUnboardShuttle'](virtualPlayer);

            expect(virtualPlayer.isOnShuttle).toBe(false);
            expect(result).toBe(false);
        });
    });

    describe('findTileAtPosition', () => {
        it('should find tile at exact position', () => {
            const game = mockGameSinglePlayer();
            const targetPos = game.board.tiles[0].position;

            const result = gateway['findTileAtPosition'](game, targetPos);

            expect(result).toBe(game.board.tiles[0]);
        });

        it('should return undefined if tile not found', () => {
            const game = mockGameSinglePlayer();
            const nonExistentPos = { x: 999, y: 999 };

            const result = gateway['findTileAtPosition'](game, nonExistentPos);

            expect(result).toBeUndefined();
        });
    });

    describe('positionsEqual', () => {
        it('should return true for equal positions', () => {
            const pos1 = { x: 5, y: 10 };
            const pos2 = { x: 5, y: 10 };

            const result = gateway['positionsEqual'](pos1, pos2);

            expect(result).toBe(true);
        });

        it('should return false for different positions', () => {
            const pos1 = { x: 5, y: 10 };
            const pos2 = { x: 6, y: 10 };

            const result = gateway['positionsEqual'](pos1, pos2);

            expect(result).toBe(false);
        });

        it('should return false if first position is undefined', () => {
            const pos2 = { x: 5, y: 10 };

            const result = gateway['positionsEqual'](undefined, pos2);

            expect(result).toBe(false);
        });

        it('should return false if second position is undefined', () => {
            const pos1 = { x: 5, y: 10 };

            const result = gateway['positionsEqual'](pos1, undefined);

            expect(result).toBe(false);
        });

        it('should return false if both positions are undefined', () => {
            const result = gateway['positionsEqual'](undefined, undefined);

            expect(result).toBe(false);
        });
    });

    describe('applyMovementCost', () => {
        it('should apply normal tile cost for non-sky tiles', () => {
            const game = mockGameSinglePlayer();
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 10, isOnShuttle: false };
            const floorTile = game.board.tiles.find(t => t.type === TileType.Ice);
            const moveDecision = {} as MoveDecision;
            const expectedMovesLeft = 10;

            if (floorTile) {
                gateway['applyMovementCost'](virtualPlayer, floorTile, moveDecision);

                expect(virtualPlayer.movesLeft).toBeLessThan(expectedMovesLeft);
            }
        });

        it('should apply shuttle cost when on shuttle on sky tile', () => {
            const virtualPlayer = { ...mockVirtualPlayer, movesLeft: 10, isOnShuttle: true };
            const skyTile: GameTile = {
                position: { x: 0, y: 0 },
                type: TileType.Sky,
                items: [],
            } as GameTile;
            const moveDecision = {} as MoveDecision;
            const expectedMovesLeft = 9;

            gateway['applyMovementCost'](virtualPlayer, skyTile, moveDecision);


            expect(virtualPlayer.movesLeft).toBe(expectedMovesLeft);
        });
    });
});
