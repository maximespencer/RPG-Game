/* eslint-disable max-lines */
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { DropInDropOutService } from '@app/services/drop-in-drop-out/drop-in-drop-out.service';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { GameService } from '@app/services/game/game.service';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { TimerService } from '@app/services/timer/timer.service';
import { TurnService } from '@app/services/turn/turn.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { AuthService } from '@app/services/auth/auth.service';
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Board } from '@common/interfaces/board.interface';
import { Character } from '@common/interfaces/character.interface';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { GameGateway } from './game.gateway';
import { FlagTransferRefusalReason } from '@common/interfaces/flag-transfer-refusal.interface';

describe('GameGateway', () => {
    let gateway: GameGateway;
    let mockRoomsService: jest.Mocked<Partial<RoomsService>>;
    let mockGameService: jest.Mocked<Partial<GameService>>;
    let mockTurnService: jest.Mocked<Partial<TurnService>>;
    let mockGameAiService: jest.Mocked<Partial<GameAiService>>;
    let mockFlagService: jest.Mocked<Partial<FlagTransferService>>;
    let mockCombatCoordinator: jest.Mocked<Partial<CombatCoordinatorService>>;
    let mockEventEmitter: jest.Mocked<Partial<EventEmitter2>>;
    let mockTimerService: jest.Mocked<Partial<TimerService>>;
    let mockSocketManager: jest.Mocked<Partial<SocketManagerService>>;
    let mockServer: jest.Mocked<Partial<Server>>;
    let mockDropInDropOut: jest.Mocked<Partial<DropInDropOutService>>;
    let mockUserStatisticsService: jest.Mocked<Partial<UserStatisticsService>>;
    const mockWalletService = { ownsAvatar: jest.fn() };
    const mockEntryFeeService = { debit: jest.fn(), refund: jest.fn(), hasPaid: jest.fn(), recordPayment: jest.fn() };
    const mockAuthService = { getAccountIdentity: jest.fn() };
    let mockGameAccessService: jest.Mocked<Partial<GameAccessService>>;
    const organizerClient = { id: 'organizer-socket', data: { userId: 'user-1' } } as unknown as Socket;

    beforeEach(async () => {
        mockRoomsService = {
            findGameByRoomId: jest.fn(),
            canStartGame: jest.fn(),
            listedGames: jest.fn(),
            deleteGame: jest.fn(),
            findPlayer: jest.fn(),
            findWaitingGameBySocketId: jest.fn(),
            findStartedGameBySocketId: jest.fn(),
            canDropIn: jest.fn(),
        };

        mockDropInDropOut = {
            dropIn: jest.fn(),
            dropOut: jest.fn(),
        };

        mockGameService = {
            initGame: jest.fn(),
            dividePlayers: jest.fn(),
            removePlayerFromBoard: jest.fn(),
            findTileFromPosition: jest.fn(),
            updatePosition: jest.fn(),
            tileHasitem: jest.fn(),
            dropFlag: jest.fn(),
        };

        mockTurnService = {
            nextTurn: jest.fn(),
            startPlayerTurn: jest.fn(),
        };

        mockGameAiService = {
            decideVirtualPlayerNextAction: jest.fn(),
        };

        mockFlagService = {
            getPlayersOfRequest: jest.fn(),
            clearRequest: jest.fn(),
            getRequest: jest.fn(),
        };

        mockCombatCoordinator = {
            forceEndCombatOnAbandon: jest.fn(),
            handleCombatEnd: jest.fn(),
            deleteCombatBoard: jest.fn(),
            handleCombatRoundEnd: jest.fn(),
            cleanupAfterGameEnd: jest.fn(),
            handleVirtualPlayerCombatEnd: jest.fn(),
        };

        mockEventEmitter = {
            emit: jest.fn(),
        };

        mockTimerService = {
            stopTimer: jest.fn(),
        };

        mockSocketManager = {
            removeAllClients: jest.fn(),
            leaveRoom: jest.fn(),
        };

        mockUserStatisticsService = {
            startGame: jest.fn(),
            markParticipantAbandoned: jest.fn(),
            cancelGame: jest.fn(),
            abortGame: jest.fn().mockResolvedValue(undefined),
            completeGame: jest.fn().mockResolvedValue(undefined),
            joinStartedGame: jest.fn(),
        };

        mockGameAccessService = {
            canAccess: jest.fn().mockResolvedValue(true),
    warnBeforeEntry: jest.fn().mockResolvedValue(false),
    blockedFrom: jest.fn().mockResolvedValue(false),
        };

        mockServer = {
            to: jest.fn().mockReturnThis(),
            except: jest.fn().mockReturnThis(),
            emit: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                GameGateway,
                { provide: RoomsService, useValue: mockRoomsService },
                { provide: GameService, useValue: mockGameService },
                { provide: TurnService, useValue: mockTurnService },
                { provide: GameAiService, useValue: mockGameAiService },
                { provide: FlagTransferService, useValue: mockFlagService },
                { provide: CombatCoordinatorService, useValue: mockCombatCoordinator },
                { provide: EventEmitter2, useValue: mockEventEmitter },
                { provide: TimerService, useValue: mockTimerService },
                { provide: SocketManagerService, useValue: mockSocketManager },
                { provide: DropInDropOutService, useValue: mockDropInDropOut },
                { provide: UserStatisticsService, useValue: mockUserStatisticsService },
                { provide: WalletService, useValue: mockWalletService },
                { provide: AuthService, useValue: mockAuthService },
                { provide: GameAccessService, useValue: mockGameAccessService },
                { provide: EntryFeeService, useValue: mockEntryFeeService },
            ],
        }).compile();

        gateway = module.get<GameGateway>(GameGateway);
        gateway.server = mockServer as unknown as Server;

        jest.clearAllMocks();
        mockWalletService.ownsAvatar.mockResolvedValue(true);
        mockEntryFeeService.debit.mockResolvedValue(null);
        mockEntryFeeService.refund.mockResolvedValue(undefined);
        mockEntryFeeService.hasPaid.mockReturnValue(false);
        mockAuthService.getAccountIdentity.mockResolvedValue({ username: 'Carl', avatar: 'assets/profile-avatars/profile1.webp', nameColor: null });
    });

    describe('handleStartGame', () => {
        it('should refuse a start request from a non-organizer', async () => {
            const game = {
                players: [
                    { socketId: 'organizer-socket', isOrganizer: true },
                    { socketId: 'player-socket', isOrganizer: false },
                ],
            } as Game;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            await gateway.handleStartGame('room1', { id: 'player-socket', data: { userId: 'user-2' } } as unknown as Socket);

            expect(mockRoomsService.canStartGame).not.toHaveBeenCalled();
            expect(mockGameService.initGame).not.toHaveBeenCalled();
        });

        it('should return early when cannot start game', async () => {
            const game = { players: [{ socketId: 'organizer-socket', isOrganizer: true }], board: {} as Board, isLocked: false } as unknown as Game;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.canStartGame as jest.Mock).mockReturnValue(false);

            await gateway.handleStartGame('room1', organizerClient);

            expect(mockServer.emit).not.toHaveBeenCalledWith(WaitingRoomEvents.UnlockedGamesUpdated, expect.anything());
            expect(mockGameService.initGame).not.toHaveBeenCalled();
        });

        it('should lock game, init and emit events', async () => {
            const game: Game = {
                roomId: 'room1',
                players: [
                    { socketId: 'organizer-socket', isOrganizer: true },
                    { socketId: 'player-socket', isOrganizer: false },
                ] as Player[],
                board: {} as GameBoard,
                isLocked: false,
                isDebug: false,
                gameMode: GameType.Classic,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.canStartGame as jest.Mock).mockReturnValue(true);
            (mockRoomsService.listedGames as jest.Mock).mockReturnValue(['a', 'b']);

            const startSpy = jest
                .spyOn(gateway as unknown as { startPlayerTurn: (roomId: string) => Promise<void> }, 'startPlayerTurn')
                .mockImplementation(async () => undefined);

            await gateway.handleStartGame('room1', organizerClient);

            expect(game.isLocked).toBe(true);
            expect(mockGameService.initGame).toHaveBeenCalledWith(game.players, game.board);
            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.NewGameStart, game);
            expect(mockUserStatisticsService.startGame).toHaveBeenCalledWith(game);
            expect(startSpy).toHaveBeenCalledWith('room1');
        });

        it('should divide players into teams when in CTF mode', async () => {
            const game: Game = {
                roomId: 'room1',
                players: [
                    { socketId: 'organizer-socket', isOrganizer: true },
                    { socketId: 'player-socket', isOrganizer: false },
                ] as Player[],
                board: {} as GameBoard,
                isLocked: false,
                isDebug: false,
                gameMode: GameType.Ctf,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.canStartGame as jest.Mock).mockReturnValue(true);
            (mockRoomsService.listedGames as jest.Mock).mockReturnValue([]);

            (mockGameService.dividePlayers as jest.Mock).mockReturnValue([[], []]);

            await gateway.handleStartGame('room1', organizerClient);

            expect(mockGameService.dividePlayers).toHaveBeenCalledWith(game.players);
            expect(game.teams).toEqual([[], []]);
        });
    });

    describe('handleEndTurn', () => {
        it('should call handlePendingFlagRequest and startPlayerTurn when a flag request exists', () => {
            (mockFlagService.getRequest as jest.Mock).mockReturnValue({ from: 'A', to: 'B' });
            mockRoomsService.findGameByRoomId.mockReturnValue({} as Game);

            const spyPending = jest
                .spyOn(gateway as unknown as { handlePendingFlagRequest: (roomId: string) => void }, 'handlePendingFlagRequest')
                .mockImplementation(() => undefined);

            const spyStart = jest
                .spyOn(gateway as unknown as { startPlayerTurn: (roomId: string) => Promise<void> }, 'startPlayerTurn')
                .mockImplementation(async () => undefined);

            gateway.handleEndTurn('room1');

            expect(spyPending).toHaveBeenCalledWith('room1');
            expect(spyStart).toHaveBeenCalledWith('room1');
        });

        it('should NOT call handlePendingFlagRequest when no request exists', () => {
            (mockFlagService.getRequest as jest.Mock).mockReturnValue(null);

            type GatewayWithPrivate = {
                handlePendingFlagRequest: (...args: unknown[]) => void;
            };

            const spy = jest.spyOn(gateway as unknown as GatewayWithPrivate, 'handlePendingFlagRequest').mockImplementation(() => undefined);

            gateway.handleEndTurn('room1');

            expect(spy).not.toHaveBeenCalled();
        });

        it('should ignore a duplicate end-turn request while the next turn is transitioning', () => {
            const game = { currPlayer: {} as Player } as Game;
            mockRoomsService.findGameByRoomId.mockReturnValue(game);
            mockTurnService.nextTurn.mockReturnValue({} as Player);

            gateway.handleEndTurn('room1');
            gateway.handleEndTurn('room1');

            expect(mockTurnService.nextTurn).toHaveBeenCalledTimes(1);
        });

        it('should ignore an end-turn request sent by a player whose turn has ended', () => {
            const game = {
                currPlayer: { socketId: 'current-socket' } as Player,
            } as Game;
            mockRoomsService.findGameByRoomId.mockReturnValue(game);

            gateway.handleEndTurn('room1', { id: 'previous-socket' } as Socket);

            expect(mockTurnService.nextTurn).not.toHaveBeenCalled();
        });

        it('should ignore a delayed virtual-player end event during another player turn', () => {
            const game = {
                currPlayer: { playerId: 'current-player' } as Player,
            } as Game;
            mockRoomsService.findGameByRoomId.mockReturnValue(game);

            gateway.handleEndTurnEvent({ roomId: 'room1', playerId: 'previous-bot' });

            expect(mockTurnService.nextTurn).not.toHaveBeenCalled();
        });
    });

    describe('startPlayerTurn (private)', () => {
        it('should return early if nextTurn returns undefined', () => {
            (mockTurnService.nextTurn as jest.Mock).mockReturnValue(undefined);

            const typedGateway = gateway as unknown as {
                startPlayerTurn: (roomId: string) => Promise<void>;
            };

            typedGateway.startPlayerTurn('room1');

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockTurnService.startPlayerTurn).not.toHaveBeenCalled();
        });

        it('should emit NextTurnCountdown and call startPlayerTurn on TurnService', () => {
            const nextPlayer = { name: 'Bob' } as unknown as Player;
            (mockTurnService.nextTurn as jest.Mock).mockReturnValue(nextPlayer);

            const typedGateway = gateway as unknown as {
                startPlayerTurn: (roomId: string) => Promise<void>;
            };

            typedGateway.startPlayerTurn('room1');

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(TurnEvents.NextTurnCountdown, { nextPlayer });
            expect(mockTurnService.startPlayerTurn).toHaveBeenCalledWith('room1', expect.any(Function), expect.any(Function));
        });
    });

    describe('startTurn (private)', () => {
        it('should return early if no game', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(undefined);

            const typedGateway = gateway as unknown as {
                startTurn: (roomId: string) => Promise<void>;
            };

            typedGateway.startTurn('room1');

            expect(mockServer.emit).not.toHaveBeenCalledWith(TurnEvents.StartTurn);
        });

        it('should emit StartTurn and NewTurn statistic', () => {
            const game: Game = {
                roomId: 'room1',
                currPlayer: { isVirtual: false, character: { characterName: 'Player' } as Character } as Player,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            const typedGateway = gateway as unknown as {
                startTurn: (roomId: string) => Promise<void>;
            };
            typedGateway.startTurn('room1');

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(TurnEvents.StartTurn);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.NewTurn, 'room1');
        });

        it('should emit VirtualPlayerTurnStarted event when currPlayer.isVirtual = true', () => {
            const game: Game = {
                roomId: 'room1',
                currPlayer: { isVirtual: true, character: { characterName: 'Player' } } as unknown as VirtualPlayer,
            } as unknown as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            const typedGateway = gateway as unknown as {
                startTurn: (roomId: string) => void;
            };

            typedGateway.startTurn('room1');

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.to('room1').emit).toHaveBeenCalledWith(TurnEvents.StartTurn);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(TurnEvents.VirtualPlayerTurnStarted, {
                roomId: 'room1',
                game,
                virtualPlayer: game.currPlayer,
            });
        });
    });

    describe('timeoutTurn (private)', () => {
        it('should emit TimerEnd', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(undefined);

            const typedGateway = gateway as unknown as {
                timeoutTurn: (roomId: string) => Promise<void>;
            };

            typedGateway.timeoutTurn('room1');

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(TurnEvents.TimerEnd);
        });

        it('should call handleEndTurn when a human player timer expires', () => {
            const game: Game = {
                roomId: 'room1',
                currPlayer: { isVirtual: false } as Player,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            const spyEnd = jest
                .spyOn(gateway as unknown as { handleEndTurn: (roomId: string) => void }, 'handleEndTurn')
                .mockImplementation(() => undefined);

            const typedGateway = gateway as unknown as {
                timeoutTurn: (roomId: string) => Promise<void>;
            };

            typedGateway.timeoutTurn('room1');

            expect(spyEnd).toHaveBeenCalledWith('room1');
        });
    });

    describe('disableDebug (private)', () => {
        let mockClient: Socket;
        let mockBroadcast: { to: jest.Mock; emit: jest.Mock };

        beforeEach(() => {
            mockBroadcast = { to: jest.fn().mockReturnThis(), emit: jest.fn() };
            mockClient = { id: 'socketX', broadcast: mockBroadcast } as unknown as Socket;
        });

        it('should disable debug and broadcast when organizer abandons', () => {
            const player = { isOrganizer: true } as Player;
            const game = { isDebug: true } as Game;

            const typedGateway = gateway as unknown as {
                disableDebug: (player: Player, game: Game, client: Socket, roomId: string) => void;
            };

            typedGateway.disableDebug(player, game, mockClient, 'room1');

            expect(game.isDebug).toBe(false);
            expect(mockBroadcast.to).toHaveBeenCalledWith('room1');
            expect(mockBroadcast.emit).toHaveBeenCalledWith(GameEvents.DebugMode, {
                newState: false,
            });
        });

        it('should do nothing if organizer but debug already off', () => {
            const player = { isOrganizer: true } as Player;
            const game = { isDebug: false } as Game;

            const typedGateway = gateway as unknown as {
                disableDebug: (player: Player, game: Game, client: Socket, roomId: string) => void;
            };

            typedGateway.disableDebug(player, game, mockClient, 'room1');

            expect(mockBroadcast.emit).not.toHaveBeenCalled();
        });

        it('should do nothing if player is not organizer', () => {
            const player = { isOrganizer: false } as Player;
            const game = { isDebug: true } as Game;

            const typedGateway = gateway as unknown as {
                disableDebug: (player: Player, game: Game, client: Socket, roomId: string) => void;
            };

            typedGateway.disableDebug(player, game, mockClient, 'room1');

            expect(mockBroadcast.emit).not.toHaveBeenCalled();
        });
    });

    describe('removePlayerFromBoard (private)', () => {
        it('should call gameService.removePlayerFromBoard and emit BoardUpdated', () => {
            const game = { roomId: 'room1', board: {} as GameBoard } as Game;
            const player = { name: 'Bob' } as unknown as Player;

            const typedGateway = gateway as unknown as {
                removePlayerFromBoard: (player: Player, game: Game) => void;
            };

            typedGateway.removePlayerFromBoard(player, game);

            expect(mockGameService.removePlayerFromBoard).toHaveBeenCalledWith(player, game);
            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.BoardUpdated, game.board);
        });
    });

    describe('a combat abandoned on the last victory needed', () => {
        const leaver = { id: 'leaver-socket', data: { userId: 'leaver-user' }, broadcast: { to: jest.fn() } } as unknown as Socket;
        let game: Game;
        let combat: Combat;

        const makePlayer = (playerId: string, name: string, socketId: string) =>
            ({ playerId, socketId, isActive: true, isVirtual: false, character: { characterName: name } }) as Player;

        beforeEach(() => {
            const [winner, loser, other] = [
                makePlayer('p1', 'Alice', 'winner-socket'),
                makePlayer('p2', 'Bob', 'leaver-socket'),
                makePlayer('p3', 'Carl', 'other-socket'),
            ];
            game = { roomId: 'room1', board: {}, players: [winner, loser, other], currPlayer: loser, gameMode: GameType.Classic } as Game;
            combat = { roomId: 'room1', attacker: { player: loser }, defender: { player: winner }, winner } as Combat;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(winner);
            (mockGameService.removePlayerFromBoard as jest.Mock).mockImplementation((player: Player) => (player.isActive = false));
            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(combat);
            (mockCombatCoordinator.handleCombatEnd as jest.Mock).mockReturnValue({ updatedBoard: {}, updatedPlayers: [] });
            (mockCombatCoordinator.handleCombatRoundEnd as jest.Mock).mockReturnValue({ type: 'GAME_OVER', payload: 'Alice' });
        });

        const abandon = async () => {
            gateway.handlePlayerAbandon(leaver, { roomId: 'room1' });
            await new Promise(process.nextTick);
        };

        it('should end the game, won by the player who stayed', async () => {
            await abandon();

            expect(mockUserStatisticsService.completeGame).toHaveBeenCalledWith(game, ['p1']);
            expect(mockServer.emit).toHaveBeenCalledWith(CombatEvents.GameOver, { winner: 'Alice', roomId: 'room1', board: game.board });
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.GameEndedTime, 'room1', expect.any(Date));
            expect(mockCombatCoordinator.cleanupAfterGameEnd).toHaveBeenCalledWith(combat);
        });

        it('should count the victory once and not start another turn', async () => {
            await abandon();

            const emitted = (mockEventEmitter.emit as jest.Mock).mock.calls.map(([event]) => event);
            expect(emitted.filter((event) => event === GameStatsEvents.CombatDone)).toHaveLength(1);
            expect(emitted).not.toContain(GameStatsEvents.GameWinner);
            expect(mockTurnService.nextTurn).not.toHaveBeenCalled();
            expect(mockCombatCoordinator.handleVirtualPlayerCombatEnd).not.toHaveBeenCalled();
            expect(mockServer.emit).not.toHaveBeenCalledWith(CombatEvents.CombatEnded, expect.anything());
        });

        it('should still end the game when its results could not be saved', async () => {
            (mockUserStatisticsService.completeGame as jest.Mock).mockRejectedValue(new Error('database down'));

            await abandon();

            expect(mockServer.emit).toHaveBeenCalledWith(CombatEvents.GameOver, expect.objectContaining({ winner: 'Alice' }));
            expect(mockCombatCoordinator.cleanupAfterGameEnd).toHaveBeenCalledWith(combat);
        });

        it('should stop the game as before when nobody is left to play against', async () => {
            game.players[2].isActive = false;

            await abandon();

            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.GameTerminated, Messages.LastPlayerRemaining);
            expect(mockServer.emit).not.toHaveBeenCalledWith(CombatEvents.GameOver, expect.anything());
        });

        it('should go on when the victory is not the last one needed', async () => {
            (mockCombatCoordinator.handleCombatRoundEnd as jest.Mock).mockReturnValue(null);

            await abandon();

            expect(mockServer.emit).toHaveBeenCalledWith(CombatEvents.CombatEnded, expect.objectContaining({ winner: combat.winner }));
            expect(mockServer.emit).not.toHaveBeenCalledWith(CombatEvents.GameOver, expect.anything());
            expect(mockTurnService.nextTurn).toHaveBeenCalled();
        });
    });

    describe('handleCombatAbandoned (private)', () => {
        it('should return early if no combat', () => {
            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(null);

            const typedGateway = gateway as unknown as {
                handleCombatAbandoned: (player: Player, roomId: string, game: Game) => void;
            };

            typedGateway.handleCombatAbandoned({ character: { characterName: 'Bob' } } as Player, 'room1', {} as Game);

            expect(mockCombatCoordinator.handleCombatEnd).not.toHaveBeenCalled();
        });

        it('should emit CombatEnded and delete combat board', () => {
            const combat: Combat = {
                attacker: { player: { playerId: 'p1' } } as CombatPlayer,
                defender: { player: { playerId: 'p2' } } as CombatPlayer,
                roomId: 'room1',
                winner: { character: { characterName: 'Alice' } } as Player,
            } as Combat;
            const end = {
                originalAttackerHP: 3,
                originalDefenderHP: 4,
                updatedBoard: {} as Board,
                updatedPlayers: [] as Player[],
            };

            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(combat);
            (mockCombatCoordinator.handleCombatEnd as jest.Mock).mockReturnValue(end);

            const game: Game = {
                board: {} as GameBoard,
                currPlayer: { character: { characterName: 'Alice' } } as Player,
            } as Game;

            const typedGateway = gateway as unknown as {
                handleCombatAbandoned: (player: Player, roomId: string, game: Game) => void;
            };

            typedGateway.handleCombatAbandoned({ character: { characterName: 'Bob' } } as Player, 'room1', game);

            expect(mockCombatCoordinator.handleCombatEnd).toHaveBeenCalledWith(combat, game.board);
            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(CombatEvents.CombatEnded, {
                combat,
                winner: combat.winner,
                board: end.updatedBoard,
                players: end.updatedPlayers,
                roomId: 'room1',
            });
            expect(mockCombatCoordinator.deleteCombatBoard).toHaveBeenCalledWith(combat);
            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.CombatDone, 'room1', 'Alice', 'p1', 'p2');
        });

        it('should let a bot go on with its turn, before any change of turn', () => {
            const combat = { attacker: { player: {} }, defender: { player: {} } } as Combat;
            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(combat);
            (mockCombatCoordinator.handleCombatEnd as jest.Mock).mockReturnValue({ updatedBoard: {}, updatedPlayers: [] });
            const game = { board: {}, currPlayer: { character: { characterName: 'Bob' } } } as Game;
            const typedGateway = gateway as unknown as {
                handleCombatAbandoned: (player: Player, roomId: string, game: Game) => void;
                handleEndTurn: (roomId: string) => void;
            };
            const endTurnSpy = jest.spyOn(typedGateway, 'handleEndTurn').mockImplementation(() => undefined);

            typedGateway.handleCombatAbandoned({ character: { characterName: 'Bob' } } as Player, 'room1', game);

            expect(mockCombatCoordinator.handleVirtualPlayerCombatEnd).toHaveBeenCalledWith(combat);
            expect((mockCombatCoordinator.handleVirtualPlayerCombatEnd as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
                endTurnSpy.mock.invocationCallOrder[0],
            );
        });

        it('should start next turn if current player abandoned', () => {
            const combat = { attacker: { player: {} }, defender: { player: {} } } as Combat;
            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(combat);
            (mockCombatCoordinator.handleCombatEnd as jest.Mock).mockReturnValue({
                originalAttackerHP: 4,
                originalDefenderHP: 3,
                updatedBoard: {} as Board,
                updatedPlayers: [],
            });

            const game: Game = {
                board: {} as GameBoard,
                currPlayer: { character: { characterName: 'Bob' } } as Player,
            } as Game;

            const endTurnSpy = jest
                .spyOn(gateway as unknown as { handleEndTurn: (roomId: string) => void }, 'handleEndTurn')
                .mockImplementation(() => undefined);

            const typedGateway = gateway as unknown as {
                handleCombatAbandoned: (player: Player, roomId: string, game: Game) => void;
            };

            typedGateway.handleCombatAbandoned({ character: { characterName: 'Bob' } } as Player, 'room1', game);

            expect(endTurnSpy).toHaveBeenCalledWith('room1');
        });
    });

    describe('handlePendingFlagRequest (private)', () => {
        it('should return early if no request', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue(null);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (roomId: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockFlagService.clearRequest).not.toHaveBeenCalled();
            expect(mockServer.emit).not.toHaveBeenCalled();
        });

        it('should emit refusal and clear request', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue({
                from: 'Alice',
                to: 'Bob',
            });

            const requester = { socketId: 'sockA' } as Player;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue({} as Game);
            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(requester);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (roomId: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockServer.to).toHaveBeenCalledWith('sockA');
            expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer, {
                reason: FlagTransferRefusalReason.TimedOut,
                playerName: 'Bob',
            });
            expect(mockFlagService.clearRequest).toHaveBeenCalledWith('room1');
        });
    });

    describe('handleDebugMode', () => {
        let mockClient: Socket;
        let mockBroadcast: { to: jest.Mock; emit: jest.Mock };

        beforeEach(() => {
            mockBroadcast = {
                to: jest.fn().mockReturnThis(),
                emit: jest.fn(),
            };

            mockClient = {
                id: 'socket1',
                broadcast: mockBroadcast,
            } as unknown as Socket;
        });

        it('should set game isDebug and broadcast event', async () => {
            const mockGame = {
                isDebug: false,
                players: [{ socketId: 'socket1', isOrganizer: true }],
            } as Game;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGame);

            await gateway.handleDebugMode({ roomId: 'room1', newState: true }, mockClient);

            expect(mockGame.isDebug).toBe(true);
            expect(mockBroadcast.to).toHaveBeenCalledWith('room1');
            expect(mockBroadcast.emit).toHaveBeenCalledWith(GameEvents.DebugMode, {
                newState: true,
            });
        });

        it('should return early if game dont exist', async () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(undefined);

            await gateway.handleDebugMode({ roomId: 'room1', newState: true }, mockClient);

            expect(mockBroadcast.emit).not.toHaveBeenCalled();
        });

        it('should toggle debug off', async () => {
            const mockGame = {
                isDebug: true,
                players: [{ socketId: 'socket1', isOrganizer: true }],
            } as Game;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGame);

            await gateway.handleDebugMode({ roomId: 'room1', newState: false }, mockClient);

            expect(mockGame.isDebug).toBe(false);
            expect(mockBroadcast.emit).toHaveBeenCalledWith(GameEvents.DebugMode, {
                newState: false,
            });
        });

        it('should reject debug changes from a non-organizer', async () => {
            const mockGame = {
                isDebug: false,
                players: [{ socketId: 'socket1', isOrganizer: false }],
            } as Game;
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGame);

            await gateway.handleDebugMode({ roomId: 'room1', newState: true }, mockClient);

            expect(mockGame.isDebug).toBe(false);
            expect(mockBroadcast.emit).not.toHaveBeenCalled();
        });
    });

    describe('handlePlayerAbandon', () => {
        let mockClient: Socket;
        let organizerGame: Game;
        let nonOrganizerGame: Game;
        let debugOffGame: Game;
        let mockBroadcast: { to: jest.Mock; emit: jest.Mock };

        beforeEach(() => {
            mockBroadcast = { to: jest.fn().mockReturnThis(), emit: jest.fn() };
            mockClient = {
                id: 'socket1',
                broadcast: mockBroadcast,
            } as unknown as Socket;

            organizerGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: true,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Alice' },
                    } as Player,
                    {
                        socketId: 'socket2',
                        isOrganizer: false,
                        isActive: true,
                        position: { x: 1, y: 0 },
                        initPosition: { x: 1, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: true,
                gameMode: GameType.Classic,
            } as Game;

            nonOrganizerGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: false,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: true,
                gameMode: GameType.Classic,
            } as Game;

            debugOffGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: true,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: false,
                gameMode: GameType.Classic,
            } as Game;

            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(null);
        });

        it('should return early if player not found', () => {
            const mockGame = {
                players: [{ socketId: 'otherSocket' }],
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith('room1');
        });

        it('should not broadcast DebugMode if player is not organizer', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(nonOrganizerGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(nonOrganizerGame.isDebug).toBe(true);
            expect(mockBroadcast.emit).not.toHaveBeenCalledWith(GameEvents.DebugMode, expect.anything());
        });

        it('should remove the abandoning socket from the game room', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(organizerGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(mockClient, 'room1');
        });

        it('should keep the current turn when a non-current organizer abandons', () => {
            organizerGame.players.push({
                socketId: 'socket3',
                playerId: 'player3',
                isOrganizer: false,
                isVirtual: false,
                isActive: true,
                character: { characterName: 'Charlie' },
            } as Player);
            organizerGame.players[0].playerId = 'organizer';
            organizerGame.players[1].playerId = 'current-player';
            organizerGame.currPlayer = organizerGame.players[1];
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(organizerGame);
            const startTurn = jest
                .spyOn(gateway as unknown as { startPlayerTurn: (roomId: string) => void }, 'startPlayerTurn')
                .mockImplementation(() => undefined);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(startTurn).not.toHaveBeenCalled();
            expect(mockTimerService.stopTimer).not.toHaveBeenCalled();
            expect(mockRoomsService.deleteGame).not.toHaveBeenCalled();
        });

        it('should not broadcast DebugMode if game is not in debug', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(debugOffGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(debugOffGame.isDebug).toBe(false);
            expect(mockBroadcast.emit).not.toHaveBeenCalledWith(GameEvents.DebugMode, expect.anything());
        });

        it('should emit PlayerQuit event for statistics', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(organizerGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.PlayerQuit, organizerGame.roomId, organizerGame.players[0].playerId);
        });

        it('should stop the timer and empty the socket room before deleting a terminated game', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(organizerGame);
            // Bob already left; as the real one does, removing the leaver marks it inactive.
            organizerGame.players[1].isActive = false;
            (mockGameService.removePlayerFromBoard as jest.Mock).mockImplementation((player: Player) => (player.isActive = false));

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.GameTerminated, Messages.AbandonGame);
            expect(mockTimerService.stopTimer).toHaveBeenCalledWith('room1');
            expect(mockSocketManager.removeAllClients).toHaveBeenCalledWith('room1');
            expect(mockRoomsService.deleteGame).toHaveBeenCalledWith('room1');
        });

        it('should call dropFlag when game mode is CTF', () => {
            const mockPlayer = {
                socketId: 'socket123',
                character: { characterName: 'Hero' },
                position: { x: 1, y: 1 },
                initPosition: { x: 0, y: 0 },
                isOrganizer: false,
                isActive: true,
            } as Player;

            const mockGameCtf: Game = {
                roomId: 'room1',
                gameMode: GameType.Ctf,
                players: [mockPlayer] as Player[],
                board: {} as GameBoard,
                isDebug: false,
                currPlayer: {
                    character: { characterName: 'SomeoneElse' },
                } as Player,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGameCtf);

            const dropFlagSpy = jest
                .spyOn(gateway as unknown as { dropFlag: (player: Player, roomId: string, game: Game) => void }, 'dropFlag')
                .mockImplementation(() => undefined);

            const client = {
                id: 'socket123',
                broadcast: { to: jest.fn().mockReturnThis(), emit: jest.fn() },
            } as unknown as Socket;

            gateway.handlePlayerAbandon(client, { roomId: 'room1' });

            expect(dropFlagSpy).toHaveBeenCalledWith(mockPlayer, 'room1', mockGameCtf);
        });
    });

    describe('dropFlag (private)', () => {
        it('should return early when gameService.dropFlag returns null', () => {
            const typedGateway = gateway as unknown as {
                dropFlag: (player: Player, roomId: string, game: Game) => void;
            };

            const player = { character: { characterName: 'Alice' } } as Player;
            const game = {} as Game;

            (mockGameService.dropFlag as jest.Mock).mockReturnValue(null);

            typedGateway.dropFlag(player, 'room1', game);

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockServer.to).not.toHaveBeenCalled();
        });

        it('should emit FlagDropped when dropFlag returns a tile', () => {
            const typedGateway = gateway as unknown as {
                dropFlag: (player: Player, roomId: string, game: Game) => void;
            };

            const player = { character: { characterName: 'Alice' } } as Player;
            const game = {} as Game;

            const mockTile = {
                position: { x: 2, y: 3 },
            };

            (mockGameService.dropFlag as jest.Mock).mockReturnValue(mockTile);

            typedGateway.dropFlag(player, 'room1', game);

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.FlagDropped, {
                position: mockTile.position,
                message: `Alice has dropped the flag!`,
            });
        });
    });

    describe('handlePendingFlagRequest (private)', () => {
        it('should return early when no players returned', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue(null);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (r: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockServer.to).not.toHaveBeenCalled();
            expect(mockFlagService.clearRequest).not.toHaveBeenCalled();
        });

        it('should emit refusal and clear request', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue({
                from: 'Alice',
                to: 'Bob',
            });

            const mockRequester = { socketId: 'sock123' } as Player;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue({} as Game);
            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(mockRequester);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (r: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockServer.to).toHaveBeenCalledWith('sock123');
            expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer, {
                reason: FlagTransferRefusalReason.TimedOut,
                playerName: 'Bob',
            });
            expect(mockFlagService.clearRequest).toHaveBeenCalledWith('room1');
        });
    });

    describe('handlePlayerAbandon - flag transfer', () => {
        it('should notify requester when receiver abandons', () => {
            const roomId = 'room1';

            const mockRequester = { socketId: 'req123' } as Player;

            const game = {
                roomId,
                players: [{ socketId: 'abandon123', character: { characterName: 'Bob' }, isActive: true } as Player],
            } as unknown as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            (mockFlagService.getRequest as jest.Mock).mockReturnValue({
                currPlayerName: 'Alice',
                targetPlayerName: 'Bob',
            });

            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(mockRequester);

            const client = { id: 'abandon123', broadcast: { to: jest.fn().mockReturnThis(), emit: jest.fn() } } as unknown as Socket;

            gateway.handlePlayerAbandon(client, { roomId });

            expect(mockServer.to).toHaveBeenCalledWith('req123');
            expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer, {
                reason: FlagTransferRefusalReason.Abandoned,
                playerName: 'Bob',
            });

            expect(mockFlagService.clearRequest).toHaveBeenCalledWith(roomId);
        });
    });

    describe('handleStartGame - updated logic', () => {
        it('should emit GameInaccessible then GameInitialization', async () => {
            const game: Game = {
                roomId: 'room1',
                players: [
                    { socketId: 'organizer-socket', isOrganizer: true },
                    { socketId: 'player-socket', isOrganizer: false },
                ] as Player[],
                board: {} as GameBoard,
                isLocked: false,
                gameMode: GameType.Classic,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.canStartGame as jest.Mock).mockReturnValue(true);
            (mockRoomsService.listedGames as jest.Mock).mockReturnValue(['A']);

            await gateway.handleStartGame('room1', organizerClient);

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged);
            expect(mockServer.to('room1').emit).toHaveBeenCalledWith(WaitingRoomEvents.GameInaccessible, {
                message: Messages.GameStarted,
                roomId: 'room1',
            });

            expect(mockServer.to('room1').emit).toHaveBeenCalledWith(GameEvents.GameInitialization, { game });
        });
    });

    describe('handlePlayerAbandon', () => {
        let mockClient: Socket;
        let organizerGame: Game;
        let nonOrganizerGame: Game;
        let debugOffGame: Game;
        let mockBroadcast: { to: jest.Mock; emit: jest.Mock };

        beforeEach(() => {
            mockBroadcast = { to: jest.fn().mockReturnThis(), emit: jest.fn() };
            mockClient = {
                id: 'socket1',
                broadcast: mockBroadcast,
            } as unknown as Socket;

            organizerGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: true,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Alice' },
                    } as Player,
                    {
                        socketId: 'socket2',
                        isOrganizer: false,
                        isActive: true,
                        position: { x: 1, y: 0 },
                        initPosition: { x: 1, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: true,
                gameMode: GameType.Classic,
            } as Game;

            nonOrganizerGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: false,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: true,
                gameMode: GameType.Classic,
            } as Game;

            debugOffGame = {
                roomId: 'room1',
                players: [
                    {
                        socketId: 'socket1',
                        isOrganizer: true,
                        isActive: true,
                        position: { x: 0, y: 0 },
                        initPosition: { x: 0, y: 0 },
                        character: { characterName: 'Bob' },
                    } as Player,
                ],
                board: makeGameBoard(BoardSize.Small, TileType.Sky),
                isDebug: false,
                gameMode: GameType.Classic,
            } as Game;

            (mockCombatCoordinator.forceEndCombatOnAbandon as jest.Mock).mockReturnValue(null);
        });

        it('should return early if player not found', () => {
            const mockGame = {
                players: [{ socketId: 'otherSocket' }],
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith('room1');
        });

        it('should not broadcast DebugMode if player is not organizer', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(nonOrganizerGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(nonOrganizerGame.isDebug).toBe(true);
            expect(mockBroadcast.emit).not.toHaveBeenCalledWith(GameEvents.DebugMode, expect.anything());
        });

        it('should not broadcast DebugMode if game is not in debug', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(debugOffGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(debugOffGame.isDebug).toBe(false);
            expect(mockBroadcast.emit).not.toHaveBeenCalledWith(GameEvents.DebugMode, expect.anything());
        });

        it('should emit PlayerQuit event for statistics', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(organizerGame);

            gateway.handlePlayerAbandon(mockClient, { roomId: 'room1' });

            expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.PlayerQuit, organizerGame.roomId, organizerGame.players[0].playerId);
        });

        it('should mark the verified account abandoned and record their loss when the game is cut short', () => {
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(nonOrganizerGame);
            const client = {
                id: 'socket1',
                data: { userId: 'user-1' },
                broadcast: mockBroadcast,
            } as unknown as Socket;

            gateway.handlePlayerAbandon(client, { roomId: 'room1' });

            expect(mockUserStatisticsService.markParticipantAbandoned).toHaveBeenCalledWith('room1', 'user-1');
            expect(mockUserStatisticsService.abortGame).toHaveBeenCalledWith(nonOrganizerGame, expect.any(Array));
            expect(mockRoomsService.deleteGame).toHaveBeenCalledWith('room1');
        });

        it('should call dropFlag when game mode is CTF', () => {
            const mockPlayer = {
                socketId: 'socket123',
                character: { characterName: 'Hero' },
                position: { x: 1, y: 1 },
                initPosition: { x: 0, y: 0 },
                isOrganizer: false,
                isActive: true,
            } as Player;

            const mockGameCtf: Game = {
                roomId: 'room1',
                gameMode: GameType.Ctf,
                players: [mockPlayer] as Player[],
                board: {} as GameBoard,
                isDebug: false,
                currPlayer: {
                    character: { characterName: 'SomeoneElse' },
                } as Player,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(mockGameCtf);

            const dropFlagSpy = jest
                .spyOn(gateway as unknown as { dropFlag: (player: Player, roomId: string, game: Game) => void }, 'dropFlag')
                .mockImplementation(() => undefined);

            const client = {
                id: 'socket123',
                broadcast: { to: jest.fn().mockReturnThis(), emit: jest.fn() },
            } as unknown as Socket;

            gateway.handlePlayerAbandon(client, { roomId: 'room1' });

            expect(dropFlagSpy).toHaveBeenCalledWith(mockPlayer, 'room1', mockGameCtf);
        });
    });

    describe('dropFlag (private)', () => {
        it('should return early when gameService.dropFlag returns null', () => {
            const typedGateway = gateway as unknown as {
                dropFlag: (player: Player, roomId: string, game: Game) => void;
            };

            const player = { character: { characterName: 'Alice' } } as Player;
            const game = {} as Game;

            (mockGameService.dropFlag as jest.Mock).mockReturnValue(null);

            typedGateway.dropFlag(player, 'room1', game);

            expect(mockServer.emit).not.toHaveBeenCalled();
            expect(mockServer.to).not.toHaveBeenCalled();
        });

        it('should emit FlagDropped when dropFlag returns a tile', () => {
            const typedGateway = gateway as unknown as {
                dropFlag: (player: Player, roomId: string, game: Game) => void;
            };

            const player = { character: { characterName: 'Alice' } } as Player;
            const game = {} as Game;

            const mockTile = {
                position: { x: 2, y: 3 },
            };

            (mockGameService.dropFlag as jest.Mock).mockReturnValue(mockTile);

            typedGateway.dropFlag(player, 'room1', game);

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.FlagDropped, {
                position: mockTile.position,
                message: `Alice has dropped the flag!`,
            });
        });
    });

    describe('handlePendingFlagRequest (private)', () => {
        it('should return early when no players returned', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue(null);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (r: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockServer.to).not.toHaveBeenCalled();
            expect(mockFlagService.clearRequest).not.toHaveBeenCalled();
        });

        it('should emit refusal and clear request', () => {
            (mockFlagService.getPlayersOfRequest as jest.Mock).mockReturnValue({
                from: 'Alice',
                to: 'Bob',
            });

            const mockRequester = { socketId: 'sock123' } as Player;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue({} as Game);
            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(mockRequester);

            const typedGateway = gateway as unknown as {
                handlePendingFlagRequest: (r: string) => void;
            };

            typedGateway.handlePendingFlagRequest('room1');

            expect(mockServer.to).toHaveBeenCalledWith('sock123');
            expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer, {
                reason: FlagTransferRefusalReason.TimedOut,
                playerName: 'Bob',
            });
            expect(mockFlagService.clearRequest).toHaveBeenCalledWith('room1');
        });
    });

    describe('handlePlayerAbandon - flag transfer', () => {
        it('should notify requester when receiver abandons', () => {
            const roomId = 'room1';

            const mockRequester = { socketId: 'req123' } as Player;

            const game = {
                roomId,
                players: [{ socketId: 'abandon123', character: { characterName: 'Bob' }, isActive: true } as Player],
            } as unknown as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);

            (mockFlagService.getRequest as jest.Mock).mockReturnValue({
                currPlayerName: 'Alice',
                targetPlayerName: 'Bob',
            });

            (mockRoomsService.findPlayer as jest.Mock).mockReturnValue(mockRequester);

            const client = { id: 'abandon123', broadcast: { to: jest.fn().mockReturnThis(), emit: jest.fn() } } as unknown as Socket;

            gateway.handlePlayerAbandon(client, { roomId });

            expect(mockServer.to).toHaveBeenCalledWith('req123');
            expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer, {
                reason: FlagTransferRefusalReason.Abandoned,
                playerName: 'Bob',
            });

            expect(mockFlagService.clearRequest).toHaveBeenCalledWith(roomId);
        });
    });

    describe('handleStartGame - updated logic', () => {
        it('should emit GameInaccessible then GameInitialization', async () => {
            const game: Game = {
                roomId: 'room1',
                players: [{ isOrganizer: true, socketId: organizerClient.id }, {}] as Player[],
                board: {} as GameBoard,
                isLocked: false,
                gameMode: GameType.Classic,
            } as Game;

            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.canStartGame as jest.Mock).mockReturnValue(true);
            (mockRoomsService.listedGames as jest.Mock).mockReturnValue(['A']);

            await gateway.handleStartGame('room1', organizerClient);

            expect(mockServer.to).toHaveBeenCalledWith('room1');
            expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged);
            expect(mockServer.to('room1').emit).toHaveBeenCalledWith(WaitingRoomEvents.GameInaccessible, {
                message: Messages.GameStarted,
                roomId: 'room1',
            });

            expect(mockServer.to('room1').emit).toHaveBeenCalledWith(GameEvents.GameInitialization, { game });
        });
    });

    describe('drop-in / drop-out', () => {
        const human = (socketId: string, name: string, overrides: Partial<Player> = {}) =>
            ({ socketId, playerId: `id-${name}`, isActive: true, character: { characterName: name } as Character, ...overrides }) as Player;
        const makeClient = (id: string, userId?: string) =>
            ({
                id,
                data: { userId },
                emit: jest.fn(),
                join: jest.fn(),
                leave: jest.fn(),
                broadcast: { to: jest.fn().mockReturnThis(), emit: jest.fn() },
            }) as unknown as Socket;

        let game: Game;

        beforeEach(() => {
            game = {
                roomId: 'room1',
                gameMode: GameType.Classic,
                isDebug: false,
                board: {} as GameBoard,
                players: [human('s1', 'Alice'), human('s2', 'Bob'), human('s3', 'Carl')],
            } as unknown as Game;
            game.currPlayer = game.players[0];
            (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(game);
            (mockRoomsService.listedGames as jest.Mock).mockReturnValue([]);
            // As the real one does: the leaver no longer counts as active.
            (mockGameService.removePlayerFromBoard as jest.Mock).mockImplementation((player: Player) => (player.isActive = false));
        });

        describe('handlePlayerAbandon', () => {
            it('should hand the leaver to the drop-out bookkeeping with its account id and leave the room channel', () => {
                const client = makeClient('s2', 'user2');

                gateway.handlePlayerAbandon(client, { roomId: 'room1' });

                expect(mockDropInDropOut.dropOut).toHaveBeenCalledWith(game, game.players[1], 'user2');
                expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(client, 'room1');
                expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GameAccessible);
                expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged);
            });

            it('should keep the current turn going when someone else leaves', () => {
                const startTurnSpy = jest.spyOn(gateway as unknown as { startPlayerTurn: (roomId: string) => void }, 'startPlayerTurn');

                gateway.handlePlayerAbandon(makeClient('s2'), { roomId: 'room1' });

                expect(startTurnSpy).not.toHaveBeenCalled();
            });

            it('should pass the turn on when the current player leaves', () => {
                const startTurnSpy = jest.spyOn(gateway as unknown as { startPlayerTurn: (roomId: string) => void }, 'startPlayerTurn');

                gateway.handlePlayerAbandon(makeClient('s1'), { roomId: 'room1' });

                expect(startTurnSpy).toHaveBeenCalledWith('room1');
            });

            it('should ignore a player who already left', () => {
                game.players[1].isActive = false;

                gateway.handlePlayerAbandon(makeClient('s2'), { roomId: 'room1' });

                expect(mockDropInDropOut.dropOut).not.toHaveBeenCalled();
            });

            it('should keep going when the last human is left with virtual players', () => {
                game.players[2].isVirtual = true;

                gateway.handlePlayerAbandon(makeClient('s2'), { roomId: 'room1' });

                expect(mockServer.emit).not.toHaveBeenCalledWith(GameEvents.GameTerminated, expect.anything());
                expect(mockRoomsService.deleteGame).not.toHaveBeenCalled();
            });

            it('should end the game and tell the last player why when nobody else is left', () => {
                game.players[2].isActive = false;

                gateway.handlePlayerAbandon(makeClient('s2'), { roomId: 'room1' });

                expect(mockServer.to).toHaveBeenCalledWith('room1');
                expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.GameTerminated, Messages.LastPlayerRemaining);
                expect(mockUserStatisticsService.abortGame).toHaveBeenCalledWith(game, [game.players[0].playerId]);
                expect(mockRoomsService.deleteGame).toHaveBeenCalledWith('room1');
            });

            it('should end the game at once when only virtual players are left', () => {
                game.players[1].isVirtual = true;
                game.players[2].isVirtual = true;

                gateway.handlePlayerAbandon(makeClient('s1'), { roomId: 'room1' });

                expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.GameTerminated, Messages.AbandonGame);
                expect(mockUserStatisticsService.abortGame).toHaveBeenCalledWith(game, []);
                expect(mockRoomsService.deleteGame).toHaveBeenCalledWith('room1');
            });

            it('should keep going while two humans are left', () => {
                gateway.handlePlayerAbandon(makeClient('s3'), { roomId: 'room1' });

                expect(mockRoomsService.deleteGame).not.toHaveBeenCalled();
            });
        });

        describe('handleDisconnect', () => {
            it('should treat a disconnect from a started game as leaving it', () => {
                (mockRoomsService.findStartedGameBySocketId as jest.Mock).mockReturnValue(game);
                const client = makeClient('s3', 'user3');

                gateway.handleDisconnect(client);

                expect(mockDropInDropOut.dropOut).toHaveBeenCalledWith(game, game.players[2], 'user3');
            });

            it('should do nothing for a socket that is in no started game', () => {
                (mockRoomsService.findStartedGameBySocketId as jest.Mock).mockReturnValue(undefined);

                gateway.handleDisconnect(makeClient('elsewhere'));

                expect(mockRoomsService.findGameByRoomId).not.toHaveBeenCalled();
            });
        });

        describe('handleDropIn', () => {
            const incoming = human('', 'Dave');

            it('should refuse a socket that is not logged in', async () => {
                const client = makeClient('s4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, expect.objectContaining({ message: Messages.NotAuthenticated }));
                expect(mockDropInDropOut.dropIn).not.toHaveBeenCalled();
            });

            it('should refuse an exclusive avatar the account has not bought', async () => {
                mockWalletService.ownsAvatar.mockResolvedValue(false);
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, expect.objectContaining({ message: Messages.AvatarNotOwned }));
                expect(mockDropInDropOut.dropIn).not.toHaveBeenCalled();
            });

            it('should refuse an unknown game', async () => {
                (mockRoomsService.findGameByRoomId as jest.Mock).mockReturnValue(undefined);
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'nope', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, expect.objectContaining({ message: Messages.GameNotFound }));
            });

            it('should refuse a socket already playing somewhere', async () => {
                (mockRoomsService.findStartedGameBySocketId as jest.Mock).mockReturnValue(game);
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, expect.objectContaining({ message: Messages.AlreadyInGame }));
            });

            it('should refuse a drop-in when friendship access was removed', async () => {
                const client = makeClient('s4', 'user4');
                (mockGameAccessService.canAccess as jest.Mock).mockResolvedValue(false);

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, {
                    code: SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED,
                    message: Messages.FriendsOnlyAccessDenied,
                });
                expect(mockDropInDropOut.dropIn).not.toHaveBeenCalled();
            });

            it('should answer a full game with GameInaccessible', async () => {
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({
                    error: { code: SocketErrorCode.GAME_LOCKED, message: Messages.GameLocked },
                });
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
                expect(client.join).not.toHaveBeenCalled();
            });

            it('should forward other refusals as errors', async () => {
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({
                    error: { code: SocketErrorCode.INVALID_DATA, message: Messages.AvatarNotFound },
                });
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, {
                    code: SocketErrorCode.INVALID_DATA,
                    message: Messages.AvatarNotFound,
                });
            });

            it('should ask a newcomer for a character, without touching the room', async () => {
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ needsCharacter: true });
                game.maxPlayers = 4;
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1' });

                expect(mockDropInDropOut.dropIn).toHaveBeenCalledWith(game, null, 's4', 'user4', expect.objectContaining({ username: 'Carl' }));
                expect(client.emit).toHaveBeenCalledWith(GameEvents.DropInNeedsCharacter, { roomId: 'room1', maxPlayers: 4 });
                expect(client.join).not.toHaveBeenCalled();
                expect(mockServer.emit).not.toHaveBeenCalled();
            });

            it('should tell a player seated during the countdown that the turn is about to start', async () => {
                const seated = human('s4', 'Dave');
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ player: seated, isReturning: false });
                (gateway as unknown as { roomsChangingTurn: Set<string> }).roomsChangingTurn.add('room1');
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(client.emit).toHaveBeenCalledWith(GameEvents.DropInAccepted, { game, player: seated, isTurnStarting: true });
            });

            it('should seat the player and tell the room', async () => {
                const seated = human('s4', 'Dave');
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ player: seated, isReturning: false });
                (mockRoomsService.canDropIn as jest.Mock).mockReturnValue(true);
                const client = makeClient('s4', 'user4');

                await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                expect(mockDropInDropOut.dropIn).toHaveBeenCalledWith(game, incoming, 's4', 'user4', expect.objectContaining({ username: 'Carl' }));
                expect(client.join).toHaveBeenCalledWith('room1');
                expect(client.emit).toHaveBeenCalledWith(GameEvents.DropInAccepted, { game, player: seated, isTurnStarting: false });
                expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.PlayersUpdated, game.players);
                expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.BoardUpdated, game.board);
                expect(mockEventEmitter.emit).toHaveBeenCalledWith(GameStatsEvents.PlayerJoined, 'room1', seated, false, undefined);
                expect(mockUserStatisticsService.joinStartedGame).toHaveBeenCalledWith('room1', 'user4', seated.playerId, 's4');
                expect(mockServer.except).not.toHaveBeenCalled();
            });

            it('should send the teams in CTF and lock the forms when the last seat is taken', async () => {
                game.teams = [];
                (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ player: human('s4', 'Dave'), isReturning: true });
                (mockRoomsService.canDropIn as jest.Mock).mockReturnValue(false);

                await gateway.handleDropIn(makeClient('s4', 'user4'), { roomId: 'room1', player: incoming });

                expect(mockServer.emit).toHaveBeenCalledWith(GameEvents.TeamsUpdated, game.teams);
                expect(mockServer.except).toHaveBeenCalledWith(['s1', 's2', 's3']);
                expect(mockServer.emit).toHaveBeenCalledWith(WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
            });

            describe('entry fee', () => {
                const ENTRY_FEE = 25;
                beforeEach(() => (game.entryFee = ENTRY_FEE));
                afterEach(() => delete game.entryFee);

                it('should debit a newcomer once, with their character', async () => {
                    const seated = human('s4', 'Dave');
                    (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ player: seated, isReturning: false });

                    await gateway.handleDropIn(makeClient('s4', 'user4'), { roomId: 'room1', player: incoming });

                    expect(mockEntryFeeService.debit).toHaveBeenCalledWith('user4', ENTRY_FEE);
                    expect(mockEntryFeeService.recordPayment).toHaveBeenCalledWith('room1', 'user4', seated.playerId, ENTRY_FEE);
                });

                it('should not debit someone asked for a character yet', async () => {
                    (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ needsCharacter: true });

                    await gateway.handleDropIn(makeClient('s4', 'user4'), { roomId: 'room1' });

                    expect(mockEntryFeeService.debit).toHaveBeenCalledWith('user4', 0);
                    expect(mockEntryFeeService.recordPayment).not.toHaveBeenCalled();
                });

                it('should not debit a player coming back who already paid', async () => {
                    mockEntryFeeService.hasPaid.mockReturnValue(true);
                    (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({ player: human('s4', 'Dave'), isReturning: true });

                    await gateway.handleDropIn(makeClient('s4', 'user4'), { roomId: 'room1', player: incoming });

                    expect(mockEntryFeeService.debit).toHaveBeenCalledWith('user4', 0);
                    expect(mockEntryFeeService.recordPayment).not.toHaveBeenCalled();
                });

                it('should keep a newcomer who cannot pay out of the game', async () => {
                    mockEntryFeeService.debit.mockResolvedValue({
                        code: SocketErrorCode.INSUFFICIENT_FUNDS,
                        message: Messages.InsufficientFundsForEntry,
                    });
                    const client = makeClient('s4', 'user4');

                    await gateway.handleDropIn(client, { roomId: 'room1', player: incoming });

                    expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.Error, {
                        code: SocketErrorCode.INSUFFICIENT_FUNDS,
                        message: Messages.InsufficientFundsForEntry,
                    });
                    expect(mockDropInDropOut.dropIn).not.toHaveBeenCalled();
                });

                it('should give the fee back when the seat could not be taken', async () => {
                    (mockDropInDropOut.dropIn as jest.Mock).mockReturnValue({
                        error: { code: SocketErrorCode.GAME_LOCKED, message: Messages.GameLocked },
                    });

                    await gateway.handleDropIn(makeClient('s4', 'user4'), { roomId: 'room1', player: incoming });

                    expect(mockEntryFeeService.refund).toHaveBeenCalledWith('user4', ENTRY_FEE);
                    expect(mockEntryFeeService.recordPayment).not.toHaveBeenCalled();
                });
            });
        });
    });
});
