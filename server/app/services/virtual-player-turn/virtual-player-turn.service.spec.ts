/* eslint-disable max-lines */
import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { GameService } from '@app/services/game/game.service';
import { GameDelayUtils } from '@app/utils/game-delay.utils';
import { BONUS_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { VirtualPlayerTurnService } from './virtual-player-turn.service';

describe('VirtualPlayerTurnService', () => {
    let service: VirtualPlayerTurnService;
    let mockGameService: GameService;
    let mockGameAiService: GameAiService;
    let mockEventEmitter: jest.Mocked<Partial<EventEmitter2>>;

    const mockPosition = { x: 5, y: 5 };
    const mockInitPosition = { x: 0, y: 0 };
    const mockPath = [{ x: 5, y: 6 }, { x: 5, y: 7 }];

    beforeEach(async () => {

        mockEventEmitter = {
            emit: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                VirtualPlayerTurnService,
                {
                    provide: GameService,
                    useValue: {
                        findTileFromPosition: jest.fn(),
                        updatePosition: jest.fn(),
                        handleMoveRide: jest.fn(),
                        tileHasitem: jest.fn(),
                    },
                },
                {
                    provide: GameAiService,
                    useValue: {
                        decideVirtualPlayerNextAction: jest.fn(),
                    },
                },
                { provide: EventEmitter2, useValue: mockEventEmitter },
            ],
        }).compile();

        service = module.get<VirtualPlayerTurnService>(VirtualPlayerTurnService);
        mockGameService = module.get<GameService>(GameService);
        mockGameAiService = module.get<GameAiService>(GameAiService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('initializeTurn', () => {
        it('should return speed bonus points when virtual player has speed bonus', () => {
            const mockVirtualPlayer = {
                character: { bonusPlus2: AttributeEnum.Speed },
            } as VirtualPlayer;

            const result = service.initializeTurn(mockVirtualPlayer);

            expect(result).toBe(VIRTUAL_PLAYER_CONSTS.speedBonusPoints);
        });

        it('should return base move points when virtual player does not have speed bonus', () => {
            const mockVirtualPlayer = {
                character: { bonusPlus2: AttributeEnum.Attack },
            } as unknown as VirtualPlayer;

            const result = service.initializeTurn(mockVirtualPlayer);

            expect(result).toBe(VIRTUAL_PLAYER_CONSTS.baseMovePoints);
        });
    });

    describe('decideNextAction', () => {
        it('should return idle decision when AI decides idle', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;

            (mockGameAiService.decideVirtualPlayerNextAction as jest.Mock).mockReturnValue({
                type: VirtualPlayerDecisionType.Idle,
            });

            const result = service.decideNextAction(mockGame, mockVirtualPlayer, true);

            expect(result).toEqual({ type: VirtualPlayerDecisionType.Idle });
            expect(mockGameAiService.decideVirtualPlayerNextAction).toHaveBeenCalledWith(mockGame, mockVirtualPlayer, BONUS_VALUE, true);
        });

        it('should return combat decision when AI decides to start combat', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;
            const mockAttacker = { playerId: 'attacker' } as Player;
            const mockDefender = { playerId: 'defender' } as Player;

            (mockGameAiService.decideVirtualPlayerNextAction as jest.Mock).mockReturnValue({
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: mockAttacker,
                defender: mockDefender,
            });

            const result = service.decideNextAction(mockGame, mockVirtualPlayer, true);

            expect(result).toEqual({
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: mockAttacker,
                defender: mockDefender,
            });
        });

        it('should return move decision when AI decides to move', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;

            (mockGameAiService.decideVirtualPlayerNextAction as jest.Mock).mockReturnValue({
                type: VirtualPlayerDecisionType.Move,
                path: mockPath,
                doorOpened: { x: 1, y: 1 },
                doorClosed: { x: 2, y: 2 },
                boardedShuttle: { x: 3, y: 3 },
                unboardedShuttle: { x: 4, y: 4 },
                pickUpFlag: false,
                isOnShuttle: true,
                usedAction: true,
                remainingMoves: 3,
            });

            const result = service.decideNextAction(mockGame, mockVirtualPlayer, false);

            expect(result).toEqual({
                type: VirtualPlayerDecisionType.Move,
                path: mockPath,
                doorOpened: { x: 1, y: 1 },
                doorClosed: { x: 2, y: 2 },
                boardedShuttle: { x: 3, y: 3 },
                unboardedShuttle: { x: 4, y: 4 },
                pickUpFlag: false,
                isOnShuttle: true,
                usedAction: true,
                remainingMoves: 3,
            });
        });

        it('should return move decision with minimal fields', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;

            (mockGameAiService.decideVirtualPlayerNextAction as jest.Mock).mockReturnValue({
                type: VirtualPlayerDecisionType.Move,
                path: mockPath,
            });

            const result = service.decideNextAction(mockGame, mockVirtualPlayer, true);

            expect(result.type).toBe(VirtualPlayerDecisionType.Move);
            expect(result.path).toEqual(mockPath);
        });
    });

    describe('toggleDoor', () => {

        it('should open closed door, emit DoorUsed and return true', () => {
            const mockDoorTile = { type: TileType.ClosedDoor };
            const mockGame = { roomId: 'roomId', board: [] } as unknown as Game;
            const mockDoorPosition = { x: 3, y: 3 };

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockDoorTile);

            const result = service.toggleDoor(mockGame, mockDoorPosition);

            expect(result).toBe(true);
            expect(mockDoorTile.type).toBe(TileType.OpenedDoor);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.DoorUsed,
                mockGame.roomId,
                mockDoorPosition,
            );
            expect(mockGameService.findTileFromPosition).toHaveBeenCalledWith(mockDoorPosition, mockGame.board);
        });

        it('should close opened door, emit DoorUsed and return true', () => {
            const mockDoorTile = { type: TileType.OpenedDoor };
            const mockGame = { board: [] } as unknown as Game;
            const mockDoorPosition = { x: 3, y: 3 };

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockDoorTile);

            const result = service.toggleDoor(mockGame, mockDoorPosition);

            expect(result).toBe(true);
            expect(mockDoorTile.type).toBe(TileType.ClosedDoor);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.DoorUsed,
                mockGame.roomId,
                mockDoorPosition,
            );
            expect(mockGameService.findTileFromPosition).toHaveBeenCalledWith(mockDoorPosition, mockGame.board);
        });

        it('should return false when tile is not a door', () => {
            const mockTile = { type: TileType.Sky };
            const mockGame = { board: [] } as unknown as Game;
            const mockDoorPosition = { x: 3, y: 3 };

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockTile);

            const result = service.toggleDoor(mockGame, mockDoorPosition);

            expect(result).toBe(false);
            expect(mockTile.type).toBe(TileType.Sky);
        });

        it('should return false when tile is not found', () => {
            const mockGame = { board: [] } as unknown as Game;
            const mockDoorPosition = { x: 3, y: 3 };

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(null);

            const result = service.toggleDoor(mockGame, mockDoorPosition);

            expect(result).toBe(false);
        });

        it('should return false when tile is undefined', () => {
            const mockGame = { board: [] } as unknown as Game;
            const mockDoorPosition = { x: 3, y: 3 };

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(undefined);

            const result = service.toggleDoor(mockGame, mockDoorPosition);

            expect(result).toBe(false);
        });
    });

    describe('executeStep', () => {
        it('does not move or record a visit for a virtual player whose turn has ended', () => {
            const mockVirtualPlayer = { playerId: 'bot' } as VirtualPlayer;
            const mockGame = { currPlayer: { playerId: 'next-player' } } as Game;

            service.executeStep(mockGame, mockPosition, mockVirtualPlayer);

            expect(mockGameService.updatePosition).not.toHaveBeenCalled();
            expect(mockGameService.handleMoveRide).not.toHaveBeenCalled();
            expect(mockEventEmitter.emit).not.toHaveBeenCalled();
        });

        it('should emit TileVisited', () => {
            const mockGame = { roomId: 'roomId' } as Game;
            const mockVirtualPlayer = { isOnShuttle: false } as VirtualPlayer;
            mockGame.currPlayer = mockVirtualPlayer;

            service.executeStep(mockGame, mockPosition, mockVirtualPlayer);

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(
                GameStatsEvents.TileVisited,
                mockGame.roomId,
                mockPosition,
                mockVirtualPlayer.playerId,
            );
        });

        it('should call updatePosition when virtual player is not on shuttle', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { isOnShuttle: false } as VirtualPlayer;
            mockGame.currPlayer = mockVirtualPlayer;

            service.executeStep(mockGame, mockPosition, mockVirtualPlayer);

            expect(mockGameService.updatePosition).toHaveBeenCalledWith(mockGame, mockPosition);
            expect(mockGameService.handleMoveRide).not.toHaveBeenCalled();
        });

        it('should call handleMoveRide when virtual player is on shuttle', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = { isOnShuttle: true } as VirtualPlayer;
            mockGame.currPlayer = mockVirtualPlayer;

            service.executeStep(mockGame, mockPosition, mockVirtualPlayer);

            expect(mockGameService.handleMoveRide).toHaveBeenCalledWith(mockGame, mockPosition);
            expect(mockGameService.updatePosition).not.toHaveBeenCalled();
        });

        it('should call updatePosition when isOnShuttle is undefined', () => {
            const mockGame = {} as Game;
            const mockVirtualPlayer = {} as VirtualPlayer;
            mockGame.currPlayer = mockVirtualPlayer;

            service.executeStep(mockGame, mockPosition, mockVirtualPlayer);

            expect(mockGameService.updatePosition).toHaveBeenCalledWith(mockGame, mockPosition);
            expect(mockGameService.handleMoveRide).not.toHaveBeenCalled();
        });
    });

    describe('pickUpFlag', () => {
        it('should pick up flag and return true when flag exists', () => {
            const mockFlagTile = { items: [{ type: ObjectType.Flag }] } as GameTile;
            const mockGame = { board: [] } as unknown as Game;
            const mockPlayer = { hasFlag: false } as Player;

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockFlagTile);
            (mockGameService.tileHasitem as jest.Mock).mockReturnValue(true);

            const result = service.pickUpFlag(mockGame, mockPlayer, mockPosition);

            expect(result).toBe(true);
            expect(mockPlayer.hasFlag).toBe(true);
            expect(mockFlagTile.items).not.toContainEqual({ type: ObjectType.Flag });
        });

        it('should return false when tile has no flag item', () => {
            const mockFlagTile = { items: [] };
            const mockGame = { board: [] } as unknown as Game;
            const mockPlayer = { hasFlag: false } as Player;

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockFlagTile);
            (mockGameService.tileHasitem as jest.Mock).mockReturnValue(false);

            const result = service.pickUpFlag(mockGame, mockPlayer, mockPosition);

            expect(result).toBe(false);
        });

        it('should return false when tile is not found', () => {
            const mockGame = { board: [] } as unknown as Game;
            const mockPlayer = { hasFlag: false } as Player;
            (mockGameService.tileHasitem as jest.Mock).mockReturnValue(false);

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(null);

            const result = service.pickUpFlag(mockGame, mockPlayer, mockPosition);

            expect(result).toBe(false);
        });

        it('should handle tile with multiple items including flag', () => {
            const mockFlagTile = {
                items: [
                    { type: ObjectType.Shuttle },
                    { type: ObjectType.Flag },
                ],
            } as GameTile;
            const mockGame = { board: [] } as unknown as Game;
            const mockPlayer = { hasFlag: false } as Player;

            (mockGameService.findTileFromPosition as jest.Mock).mockReturnValue(mockFlagTile);
            (mockGameService.tileHasitem as jest.Mock).mockReturnValue(true);

            const result = service.pickUpFlag(mockGame, mockPlayer, mockPosition);

            expect(result).toBe(true);
            expect(mockPlayer.hasFlag).toBe(true);
        });
    });

    describe('checkCtfVictory', () => {
        it('should return true when player has flag and is at init position in CTF mode', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockPlayer = {
                hasFlag: true,
                position: mockInitPosition,
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(true);
        });

        it('should return false when game mode is not CTF', () => {
            const mockGame = { gameMode: GameType.Classic } as Game;
            const mockPlayer = {
                hasFlag: true,
                position: mockInitPosition,
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(false);
        });

        it('should return false when player does not have flag', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockPlayer = {
                hasFlag: false,
                position: mockInitPosition,
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(false);
        });

        it('should return false when player is not at init position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockPlayer = {
                hasFlag: true,
                position: mockPosition,
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(false);
        });

        it('should return false when only x matches init position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockPlayer = {
                hasFlag: true,
                position: { x: 0, y: 5 },
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(false);
        });

        it('should return false when only y matches init position', () => {
            const mockGame = { gameMode: GameType.Ctf } as Game;
            const mockPlayer = {
                hasFlag: true,
                position: { x: 5, y: 0 },
                initPosition: mockInitPosition,
            } as Player;

            const result = service.checkCtfVictory(mockGame, mockPlayer);

            expect(result).toBe(false);
        });
    });

    describe('shouldContinueTurn', () => {
        it('should return true when virtual player has moves left', () => {
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;

            const result = service.shouldContinueTurn(mockVirtualPlayer, false);

            expect(result).toBe(true);
        });

        it('should return true when has action is true', () => {
            const mockVirtualPlayer = { movesLeft: 0 } as VirtualPlayer;

            const result = service.shouldContinueTurn(mockVirtualPlayer, true);

            expect(result).toBe(true);
        });

        it('should return true when both moves left and has action', () => {
            const mockVirtualPlayer = { movesLeft: BONUS_VALUE } as VirtualPlayer;

            const result = service.shouldContinueTurn(mockVirtualPlayer, true);

            expect(result).toBe(true);
        });

        it('should return false when no moves left and no action', () => {
            const mockVirtualPlayer = { movesLeft: 0 } as VirtualPlayer;

            const result = service.shouldContinueTurn(mockVirtualPlayer, false);

            expect(result).toBe(false);
        });

        it('should return false when moves left is negative', () => {
            const mockVirtualPlayer = { movesLeft: -1 } as VirtualPlayer;

            const result = service.shouldContinueTurn(mockVirtualPlayer, false);

            expect(result).toBe(false);
        });
    });

    describe('delay methods', () => {
        beforeEach(() => {
            jest.spyOn(GameDelayUtils, 'delayRandom').mockResolvedValue(undefined);
        });

        it('should call delayRandom with decision delay bounds', async () => {
            await service.applyDecisionDelay();

            expect(GameDelayUtils.delayRandom).toHaveBeenCalledWith(
                VIRTUAL_PLAYER_CONSTS.decisionDelayMin,
                VIRTUAL_PLAYER_CONSTS.decisionDelayMax,
            );
        });

        it('should call delayRandom with door delay bounds', async () => {
            await service.applyDoorDelay();

            expect(GameDelayUtils.delayRandom).toHaveBeenCalledWith(
                VIRTUAL_PLAYER_CONSTS.doorOpenDelayMin,
                VIRTUAL_PLAYER_CONSTS.doorOpenDelayMax,
            );
        });

        it('should call delayRandom with move step delay bounds', async () => {
            await service.applyMoveStepDelay();

            expect(GameDelayUtils.delayRandom).toHaveBeenCalledWith(
                VIRTUAL_PLAYER_CONSTS.moveStepDelayMin,
                VIRTUAL_PLAYER_CONSTS.moveStepDelayMax,
            );
        });

        it('should call delayRandom with after action delay bounds', async () => {
            await service.applyAfterActionDelay();

            expect(GameDelayUtils.delayRandom).toHaveBeenCalledWith(
                VIRTUAL_PLAYER_CONSTS.afterActionDelayMin,
                VIRTUAL_PLAYER_CONSTS.afterActionDelayMax,
            );
        });

        it('should call delayRandom with post combat delay bounds', async () => {
            await service.applyPostCombatDelay();

            expect(GameDelayUtils.delayRandom).toHaveBeenCalledWith(
                VIRTUAL_PLAYER_CONSTS.closePopUpDelay,
                VIRTUAL_PLAYER_CONSTS.closePopUpDelay,
            );
        });
    });
});
