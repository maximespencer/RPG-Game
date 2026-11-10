/* eslint-disable max-lines */
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Team } from '@common/enums/team.enum';
import { Character } from '@common/interfaces/character.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { MovementGateway } from './movement.gateway';

describe('MovementGateway', () => {
    let gateway: MovementGateway;
    let roomsService: jest.Mocked<RoomsService>;
    let gameService: jest.Mocked<GameService>;
    const mockServer: Partial<Server> = {
        to: jest.fn().mockReturnThis(),
        emit: jest.fn(),
    };

    const mockEventEmitter = {
        emit: jest.fn(),
    };
    const mockUserStatisticsService = {
        completeGame: jest.fn().mockResolvedValue(undefined),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MovementGateway,
                GameService,
                RoomsService,
                {
                    provide: RoomsService,
                    useValue: { findGameByRoomId: jest.fn(), deleteGame: jest.fn(), findPlayer: jest.fn() },
                },
                {
                    provide: GameService,
                    useValue: {
                        updatePosition: jest.fn(),
                        tileHasitem: jest.fn(),
                        handleMoveRide: jest.fn(),
                        findTileFromPosition: jest.fn(),
                    },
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

        gateway = module.get<MovementGateway>(MovementGateway);
        roomsService = module.get(RoomsService);
        gameService = module.get(GameService);

        gateway.server = mockServer as Server;
        jest.clearAllMocks();
    });

    it('should be defined', () => {
        expect(gateway).toBeDefined();
    });

    describe('handleMoveIntent', () => {
        it('should reject a client that is not the current player', () => {
            const client = { id: 'other', emit: jest.fn() } as unknown as Socket;
            roomsService.findGameByRoomId.mockReturnValue({
                currPlayer: { socketId: 'current' },
            } as Game);

            gateway.handleMoveIntent(client, { roomId: 'room1', direction: { x: 1, y: 0 } });

            expect(client.emit).toHaveBeenCalledWith(MovementEvents.MovementRejected, { message: 'Déplacement non autorisé.' });
            expect(gameService.updatePosition).not.toHaveBeenCalled();
        });

        it('should validate and apply a directional move on the server', async () => {
            const expectedRemainingMoves = 3;
            const client = { id: 'current', emit: jest.fn() } as unknown as Socket;
            const destination: GameTile = {
                type: TileType.Moon,
                position: { x: 2, y: 1 },
                items: [],
            };
            const player = {
                socketId: 'current',
                playerId: 'p1',
                position: { x: 1, y: 1 },
                isFrozen: false,
            } as Player;
            const game = {
                roomId: 'room1',
                currPlayer: player,
                board: { tiles: [destination] },
                movesRemaining: 4,
                gameMode: GameType.Classic,
            } as Game;
            roomsService.findGameByRoomId.mockReturnValue(game);
            gameService.findTileFromPosition.mockReturnValue(destination);

            await gateway.handleMoveIntent(client, { roomId: 'room1', direction: { x: 1, y: 0 } });

            expect(gameService.updatePosition).toHaveBeenCalledWith(game, destination.position);
            expect(game.movesRemaining).toBe(expectedRemainingMoves);
            expect(mockServer.emit).toHaveBeenCalledWith(MovementEvents.MovementState, {
                roomId: 'room1',
                playerId: 'p1',
                movesRemaining: expectedRemainingMoves,
                baseMovesRemaining: expectedRemainingMoves,
                bonusMovesRemaining: 0,
                accessiblePositions: [destination.position],
                board: game.board,
            });
        });
    });

    it('should call gameService.updatePosition and emit event when game is found', () => {
        const roomId = 'room123';
        const newPosition: Vec2 = { x: 2, y: 3 };
        const mockBoard: GameBoard = { tiles: [{ type: TileType.Sky, position: newPosition, items: [] } as GameTile] };

        const mockPlayer: Player = {
            playerId: '123',
            socketId: 'current',
            isFrozen: false,
        } as Player;

        const mockGame: Game = { roomId, board: mockBoard, currPlayer: mockPlayer, isDebug: true } as Game;

        const moveType: MoveType = MoveType.DebugJump;

        const emitSpy = jest.spyOn(gateway['eventEmitter'], 'emit');

        roomsService.findGameByRoomId.mockReturnValue(mockGame);

        gateway.handleMoveRequest({ roomId, newPosition, moveType }, { id: 'current' } as Socket);

        expect(roomsService.findGameByRoomId).toHaveBeenCalledWith(roomId);
        expect(gameService.updatePosition).toHaveBeenCalledWith(mockGame, newPosition);
        expect(mockServer.to).toHaveBeenCalledWith(roomId);
        expect(mockServer.emit).toHaveBeenCalledWith(MovementEvents.CurrPlayerMoved, { roomId, board: mockBoard, newPosition, moveType });
        expect(emitSpy).toHaveBeenCalledWith(GameStatsEvents.TileVisited, roomId, newPosition, mockPlayer.playerId);
    });

    it('should emit flagHolder if moveType is teleportation', () => {
        const roomId = 'room123';
        const newPosition: Vec2 = { x: 2, y: 3 };
        const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

        mockBoard.tiles[0].type = TileType.Teleportation;
        mockBoard.tiles[0].teleportationData = {
            sharedId: 'tp1',
            pairIndex: 0,
            overWrittenTile: {
                type: TileType.Sky,
                position: { x: 0, y: 0 },
                items: [],
            },
        };
        mockBoard.tiles[1].type = TileType.Teleportation;
        mockBoard.tiles[1].teleportationData = {
            sharedId: 'tp1',
            pairIndex: 1,
            overWrittenTile: {
                type: TileType.Sky,
                position: { x: 2, y: 3 },
                items: [],
            },
        };

        const mockPlayer: Player = {
            character: { characterName: 'Player' },
            playerId: '123',
        } as Player;
        const mockGame: Game = { roomId, board: mockBoard, currPlayer: mockPlayer, boardSize: BoardSize.Small } as Game;
        const moveType: MoveType = MoveType.Teleportation;

        const emitSpy = jest.spyOn(gateway['eventEmitter'], 'emit');

        roomsService.findGameByRoomId.mockReturnValue(mockGame);

        gateway['applyAuthorizedMove'](mockGame, newPosition, moveType);
        expect(emitSpy).toHaveBeenCalledWith(GameStatsEvents.TileVisited, roomId, newPosition, mockPlayer.playerId);
        expect(emitSpy).toHaveBeenCalledWith(GameStatsEvents.Teleportation, roomId);
        // A teleport is no flag pickup (3.5.5.7 / 3.5.5.13).
        expect(emitSpy).not.toHaveBeenCalledWith(GameStatsEvents.FlagHolder, roomId, mockGame.currPlayer.playerId);
    });

    it('should not emit if game is not found', () => {
        const roomId = 'missingRoom';
        const newPosition: Vec2 = { x: 1, y: 1 };
        roomsService.findGameByRoomId.mockReturnValue(undefined);
        const moveType: MoveType = MoveType.DebugJump;

        gateway.handleMoveRequest({ roomId, newPosition, moveType }, { id: 'current' } as Socket);

        expect(gameService.updatePosition).not.toHaveBeenCalled();
        expect(mockServer.emit).not.toHaveBeenCalled();
    });

    describe('takeFlag', () => {
        it('should pick up the flag when player steps on the flag tile in CTF mode', () => {
            const roomId = 'room123';

            const mockPlayer = {
                character: { characterName: 'John' },
                hasFlag: false,
                playerId: '123',
            };

            const flagPosition = { x: 4, y: 5 };

            const mockTile = {
                position: flagPosition,
                items: [{ type: ObjectType.Flag }],
            };

            const mockBoard: GameBoard = {
                tiles: [mockTile],
            } as GameBoard;

            const mockGame: Game = {
                roomId,
                players: [mockPlayer],
                currPlayer: mockPlayer,
                board: mockBoard,
                gameMode: GameType.Ctf,
            } as Game;

            const newPosition = { ...flagPosition };
            const emitSpy = jest.spyOn(gateway['eventEmitter'], 'emit');

            gateway['takeFlag'](mockGame, roomId, newPosition);

            expect(mockTile.items).not.toContainEqual({ type: ObjectType.Flag });
            expect(mockPlayer.hasFlag).toBe(true);
            expect(emitSpy).toHaveBeenCalledWith(GameStatsEvents.FlagHolder, roomId, mockGame.currPlayer.playerId);
            expect(mockServer.to).toHaveBeenCalledWith(roomId);
            expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.PlayersUpdated, mockGame.players);

            expect(mockServer.emit).toHaveBeenCalledWith(MovementEvents.TakeFlag, mockPlayer);
        });

        it('should NOT pick flag if tile does not match new position', () => {
            const roomId = 'room123';

            const mockPlayer = {
                hasFlag: false,
            };

            const mockTile = {
                position: { x: 4, y: 5 },
                items: [{ type: ObjectType.Flag }],
            };

            const mockBoard: GameBoard = {
                tiles: [mockTile],
            } as GameBoard;

            const mockGame: Game = {
                roomId,
                players: [mockPlayer],
                currPlayer: mockPlayer,
                board: mockBoard,
                gameMode: GameType.Ctf,
            } as Game;

            const newPosition = { x: 0, y: 0 };

            gateway['takeFlag'](mockGame, roomId, newPosition);

            expect(mockTile.items).toContainEqual({ type: ObjectType.Flag });
            expect(mockPlayer.hasFlag).toBe(false);
            expect(mockServer.emit).not.toHaveBeenCalled();
        });

        it('should do nothing if game is NOT CTF mode', () => {
            const roomId = 'room123';

            const mockPlayer = {
                hasFlag: false,
            };

            const mockTile = {
                position: { x: 4, y: 5 },
                items: [],
            };

            const mockBoard: GameBoard = {
                tiles: [mockTile],
            } as GameBoard;

            const mockGame: Game = {
                roomId,
                players: [mockPlayer],
                currPlayer: mockPlayer,
                board: mockBoard,
                gameMode: GameType.Classic,
            } as Game;

            const newPosition = { x: 4, y: 5 };

            gateway['takeFlag'](mockGame, roomId, newPosition);

            expect(mockPlayer.hasFlag).toBe(false);
            expect(mockServer.emit).not.toHaveBeenCalled();
        });
    });

    it('should reject the legacy movement event for non-debug movement', () => {
        const roomId = 'room123';
        const newPosition: Vec2 = { x: 3, y: 3 };
        const mockBoard: GameBoard = { tiles: [] };

        const mockGame: Game = {
            roomId,
            board: mockBoard,
            currPlayer: { isFrozen: false } as Player,
        } as Game;

        roomsService.findGameByRoomId.mockReturnValue(mockGame);
        gameService.handleMoveRide = jest.fn();

        gateway.handleMoveRequest({ roomId, newPosition, moveType: MoveType.Riding }, { id: 'current' } as Socket);

        expect(gameService.handleMoveRide).not.toHaveBeenCalled();
        expect(mockServer.emit).not.toHaveBeenCalled();
    });

    it('should return early when currPlayer isFrozen', () => {
        const roomId = 'room1';
        const newPosition: Vec2 = { x: 1, y: 1 };

        const mockGame: Game = {
            roomId,
            currPlayer: { isFrozen: true } as Player,
        } as Game;

        roomsService.findGameByRoomId.mockReturnValue(mockGame);

        gateway.handleMoveRequest({ roomId, newPosition, moveType: MoveType.ArrowMove }, { id: 'current' } as Socket);

        expect(gameService.updatePosition).not.toHaveBeenCalled();
        expect(mockServer.emit).not.toHaveBeenCalled();
    });

    it('should update position and emit UnboardedSpaceship event', () => {
        const roomId = 'room1';
        const newPosition: Vec2 = { x: 2, y: 2 };
        const mockBoard: GameBoard = { tiles: [] };

        const mockGame: Game = {
            roomId,
            board: mockBoard,
            currPlayer: { character: { characterName: 'Bob' } } as Player,
        } as Game;

        roomsService.findGameByRoomId.mockReturnValue(mockGame);
        gameService.findTileFromPosition.mockReturnValue({ type: TileType.Sky } as GameTile);

        gateway.handleUnboardRequest({ roomId, newPosition, moveType: MoveType.DebugJump });

        expect(gameService.updatePosition).toHaveBeenCalledWith(mockGame, newPosition);
        expect(mockServer.to).toHaveBeenCalledWith(roomId);
        expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.UnboardedSpaceship, {
            board: mockBoard,
            newPosition,
            moveType: MoveType.DebugJump,
        });
    });

    it('should do nothing if game not found in unboard request', () => {
        roomsService.findGameByRoomId.mockReturnValue(undefined);

        gateway.handleUnboardRequest({
            roomId: 'missing',
            newPosition: { x: 0, y: 0 },
            moveType: MoveType.DebugJump,
        });

        expect(gameService.updatePosition).not.toHaveBeenCalled();
        expect(mockServer.emit).not.toHaveBeenCalled();
    });

    it('should do nothing if not in CTF mode', () => {
        const mockGame: Game = {
            gameMode: GameType.Classic,
            currPlayer: { hasFlag: true, position: { x: 0, y: 0 }, initPosition: { x: 0, y: 0 } } as Player,
        } as Game;

        gateway['handleCtfVictoryCheck'](mockGame);

        expect(mockServer.emit).not.toHaveBeenCalled();
        expect(roomsService.deleteGame).not.toHaveBeenCalled();
    });

    it('should do nothing if currPlayer does not have flag', () => {
        const mockGame: Game = {
            gameMode: GameType.Ctf,
            currPlayer: {
                hasFlag: false,
                position: { x: 1, y: 1 },
                initPosition: { x: 1, y: 1 },
            } as Player,
        } as Game;

        gateway['handleCtfVictoryCheck'](mockGame);

        expect(mockServer.emit).not.toHaveBeenCalled();
        expect(roomsService.deleteGame).not.toHaveBeenCalled();
    });

    it('should persist the winning team before emitting GameOverCTF', async () => {
        const mockPlayerOne: Player = {
            playerId: 'player-1',
            hasFlag: true,
            position: { x: 3, y: 3 },
            initPosition: { x: 3, y: 3 },
            character: { characterName: 'PlayerOne' } as Character,
        } as Player;

        const mockPlayerTwo: Player = {
            playerId: 'player-2',
            character: { characterName: 'PlayerTwo' } as Character,
        } as Player;

        const mockGame: Game = {
            roomId: 'room123',
            gameMode: GameType.Ctf,
            currPlayer: mockPlayerOne,
            players: [mockPlayerOne, mockPlayerTwo],
            teams: [
                { name: Team.TeamA, members: [mockPlayerOne] },
                { name: Team.TeamB, members: [mockPlayerTwo] },
            ],
        } as Game;

        await gateway['handleCtfVictoryCheck'](mockGame);

        expect(mockUserStatisticsService.completeGame).toHaveBeenCalledWith(mockGame, [mockPlayerOne.playerId]);

        expect(mockServer.to).toHaveBeenCalledWith('room123');
        expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.GameOverCTF, mockPlayerOne);
        // The end-of-game duration stops at the win (3.5.5.2).
        expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.GameEndedTime, 'room123', expect.any(Date));

        expect(roomsService.deleteGame).toHaveBeenCalledWith('room123');
        expect(mockUserStatisticsService.completeGame.mock.invocationCallOrder[0]).toBeLessThan(roomsService.deleteGame.mock.invocationCallOrder[0]);
    });
});
