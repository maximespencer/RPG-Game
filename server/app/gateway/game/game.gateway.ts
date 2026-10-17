import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { DropInDropOutService } from '@app/services/drop-in-drop-out/drop-in-drop-out.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { TurnService } from '@app/services/turn/turn.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { GameType } from '@common/enums/game-type.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Inject } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class GameGateway implements OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    @Inject(GameService) private readonly gameService: GameService;
    @Inject(TurnService) private readonly turnService: TurnService;
    @Inject(RoomsService) private readonly roomsService: RoomsService;
    @Inject(FlagTransferService) private readonly flagTransferService: FlagTransferService;
    @Inject(EventEmitter2) private readonly eventEmitter: EventEmitter2;
    @Inject(CombatCoordinatorService) private readonly combatCoordinator: CombatCoordinatorService;
    @Inject(DropInDropOutService) private readonly dropInDropOutService: DropInDropOutService;
    @Inject(UserStatisticsService) private readonly userStatisticsService: UserStatisticsService;

    @SubscribeMessage(WaitingRoomEvents.StartGame)
    async handleStartGame(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
        const game = this.roomsService.findGameByRoomId(roomId);
        const isOrganizer = game?.players.some((player) => player.isOrganizer && player.socketId === client?.id);
        if (!client?.data?.userId || !isOrganizer) return;
        if (!this.roomsService.canStartGame(game)) return;

        game.isLocked = true;
        game.hasStarted = true;
        this.server.to(roomId).emit(WaitingRoomEvents.GameInaccessible, {
            message: Messages.GameStarted,
            roomId,
        });

        const unlocked = this.roomsService.sendUnlockedGames();
        this.server.emit(WaitingRoomEvents.UnlockedGamesUpdated, unlocked);

        game.freeStartingPoints = this.gameService.initGame(game.players, game.board);

        if (game.gameMode === GameType.Ctf) {
            game.teams = this.gameService.dividePlayers(game.players);
        }

        this.userStatisticsService.startGame(game);

        this.server.to(roomId).emit(GameEvents.GameInitialization, { game });
        this.eventEmitter.emit(GameStatsEvents.NewGameStart, game);

        this.startPlayerTurn(roomId);
    }

    @SubscribeMessage(TurnEvents.EndTurn)
    handleEndTurn(@MessageBody() roomId: string) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return;
        const sanctuaryStates = this.gameService.checkSanctuaryStates(game, game.currPlayer);

        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, sanctuaryStates);
        const flagRequest = this.flagTransferService.getRequest(roomId);
        if (flagRequest) {
            this.handlePendingFlagRequest(roomId);
        }
        this.startPlayerTurn(roomId);
    }

    @OnEvent(TurnEvents.EndTurn)
    handleEndTurnEvent(data: { roomId: string }) {
        this.startPlayerTurn(data.roomId);
    }

    @SubscribeMessage(GameEvents.AbandonGame)
    handlePlayerAbandon(@ConnectedSocket() client: Socket, @MessageBody() data: { roomId: string }) {
        const { roomId } = data;
        const socketId = client.id;
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return;
        // isActive: a player who already left (abandon, then disconnect) must not leave twice.
        const player = game.players.find(playerItem => playerItem.isActive && playerItem.socketId === socketId);
        if (!player) return;

        if (client.data?.userId) {
            this.userStatisticsService.markParticipantAbandoned(roomId, client.data.userId);
        }

        const request = this.flagTransferService.getRequest(roomId);
        if (request) {
            const from = request.currPlayerName;
            const to = request.targetPlayerName;
            const abandoningId = player.character.characterName;

            if (abandoningId === from) {
                const receiver = this.roomsService.findPlayer(game, to);
                if (receiver) this.server.to(receiver.socketId).emit(
                    ActionEvents.RefuseFlagTransfer,
                    `${from} a abandonné la partie. Demande annulée`,
                );
            }

            else if (abandoningId === to) {
                const requester = this.roomsService.findPlayer(game, from);
                if (requester) this.server.to(requester.socketId).emit(
                    ActionEvents.RefuseFlagTransfer,
                    `${to} a abandonné la partie. Demande annulée`,
                );
            }

            this.flagTransferService.clearRequest(roomId);
            player.isFrozen = false;
            game.players.forEach(gamePlayer => gamePlayer.isFrozen = false);
        }

        if (game.gameMode === GameType.Ctf) {
            this.dropFlag(player, roomId, game);
        }

        this.disableDebug(player, game, client, roomId);
        this.gameService.resetSanctuariesForPlayer(game, player);
        this.removePlayerFromBoard(player, game);
        this.dropInDropOutService.dropOut(game, player, client.data?.userId);
        this.handleCombatAbandoned(player, roomId, game);
        // Otherwise the socket keeps hearing this game's events from wherever it goes next.
        client.leave(roomId);

        this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, game.sanctuaryStates);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [player.character.characterName],
            type: LogType.PlayerAbandon,
            globalType: LogType.GameLog
        });

        const activePlayers = game.players.filter(playerElement => playerElement.isActive);
        const activeHumans = activePlayers.filter(humanPlayer => !humanPlayer.isVirtual);
        if (activeHumans.length === 0) {
            this.server.to(roomId).emit(GameEvents.GameTerminated, Messages.AbandonGame);
            this.userStatisticsService.cancelGame(roomId);
            this.roomsService.deleteGame(roomId);
        }
        else if (activePlayers.length === 1) {
            this.server.to(roomId).emit(GameEvents.GameTerminated, Messages.AbandonGame);
            this.userStatisticsService.cancelGame(roomId);
            this.roomsService.deleteGame(roomId);
        }
        else this.startPlayerTurn(roomId);

        this.server.to(client.id).emit(GameEvents.AbandonGame, 'Tu as abandonné la partie.');
        this.eventEmitter.emit(GameStatsEvents.PlayerQuit, roomId);

        if (this.endGameIfNotEnoughPlayers(game)) return;

        this.broadcastJoinableGames();
        this.server.to(roomId).emit(WaitingRoomEvents.GameAccessible);
        // The leaver's turn is over; anyone else's turn just goes on.
        if (game.currPlayer?.playerId === player.playerId) this.startPlayerTurn(roomId);
    }

    // Closing the app or losing the connection mid-game counts as leaving it: a drop-out when the
    // option is on, an abandon otherwise.
    handleDisconnect(client: Socket) {
        const game = this.roomsService.findStartedGameBySocketId(client.id);
        if (game) this.handlePlayerAbandon(client, { roomId: game.roomId });
    }

    // Sent without a player first: someone coming back is seated as they were, anyone else is asked
    // for a character (DropInNeedsCharacter) and sends it with a second DropIn.
    @SubscribeMessage(GameEvents.DropIn)
    handleDropIn(@ConnectedSocket() client: Socket, @MessageBody() data: { roomId: string, player?: Player | null }) {
        const userId: string | undefined = client.data?.userId;
        if (!userId) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);

        const game = this.roomsService.findGameByRoomId(data?.roomId);
        if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

        const isAlreadyPlaying = this.roomsService.findWaitingGameBySocketId(client.id) || this.roomsService.findStartedGameBySocketId(client.id);
        if (isAlreadyPlaying) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AlreadyInGame);

        const { player, isReturning, needsCharacter, error } = this.dropInDropOutService.dropIn(game, data.player ?? null, client.id, userId);
        if (error?.code === SocketErrorCode.GAME_LOCKED) return client.emit(WaitingRoomEvents.GameInaccessible, error.message);
        if (error) return this.emitError(client, error.code, error.message);
        if (needsCharacter) return client.emit(GameEvents.DropInNeedsCharacter, { roomId: game.roomId, maxPlayers: game.maxPlayers });

        client.join(game.roomId);
        client.emit(GameEvents.DropInAccepted, { game, player });

        this.server.to(game.roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
        this.server.to(game.roomId).emit(GameEvents.BoardUpdated, game.board);
        if (game.teams) this.server.to(game.roomId).emit(GameEvents.TeamsUpdated, game.teams);
        this.eventEmitter.emit(GameStatsEvents.PlayerJoined, game.roomId, player, isReturning);

        this.broadcastJoinableGames();
        if (!this.roomsService.canDropIn(game)) {
            const playingSockets = game.players.filter(gamePlayer => gamePlayer.isActive).map(gamePlayer => gamePlayer.socketId);
            this.server.to(game.roomId).except(playingSockets).emit(WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
        }
    }

    @SubscribeMessage(GameEvents.DebugMode)
    async handleDebugMode(@MessageBody() data: { roomId: string, newState: boolean }, @ConnectedSocket() client: Socket) {
        const game = this.roomsService.findGameByRoomId(data.roomId);
        if (!game) return;
        game.isDebug = data.newState;
        client.broadcast.to(data.roomId).emit(GameEvents.DebugMode, { newState: data.newState });
        if (game.isDebug) {
            this.server.to(data.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [],
                type: LogType.DebugEnabled,
                globalType: LogType.DebugLog
            });
        }
        else {
            this.server.to(data.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [],
                type: LogType.DebugDisabled,
                globalType: LogType.DebugLog
            });
        }
    }

    /**
     * Ends the game when only bots are left (on the spot), or when a single player is left with
     * nobody to play against (told why the game stops). A last human still playing bots goes on.
     */
    private endGameIfNotEnoughPlayers(game: Game): boolean {
        const activePlayers = game.players.filter(gamePlayer => gamePlayer.isActive);
        const hasHuman = activePlayers.some(gamePlayer => !gamePlayer.isVirtual);
        if (hasHuman && activePlayers.length > 1) return false;

        const message = hasHuman ? Messages.LastPlayerRemaining : Messages.AbandonGame;
        this.server.to(game.roomId).emit(GameEvents.GameTerminated, message);
        this.roomsService.deleteGame(game.roomId);
        this.broadcastJoinableGames();
        return true;
    }

    private broadcastJoinableGames(): void {
        this.server.emit(WaitingRoomEvents.UnlockedGamesUpdated, this.roomsService.sendUnlockedGames());
    }

    private emitError(client: Socket, code: SocketErrorCode, message: string) {
        const error: SocketError = { code, message };
        client.emit(WaitingRoomEvents.Error, error);
    }

    private disableDebug(player: Player, game: Game, client: Socket, roomId: string) {
        if (player.isOrganizer && game.isDebug) {
            game.isDebug = false;
            client.broadcast.to(roomId).emit(GameEvents.DebugMode, { newState: false });
        }
    }

    private removePlayerFromBoard(player: Player, game: Game) {
        this.gameService.removePlayerFromBoard(player, game);
        this.server.to(game.roomId).emit(GameEvents.BoardUpdated, game.board);
    }

    private handleCombatAbandoned(player: Player, roomId: string, game: Game) {
        const combat = this.combatCoordinator.forceEndCombatOnAbandon(player.character.characterName, roomId);
        if (!combat) return;

        const end = this.combatCoordinator.handleCombatEnd(combat, game.board);

        this.server.to(roomId).emit(CombatEvents.CombatEnded, {
            combat,
            winner: combat.winner,
            board: end.updatedBoard,
            players: end.updatedPlayers,
            roomId
        });

        this.combatCoordinator.deleteCombatBoard(combat);

        if (game.currPlayer.character.characterName === player.character.characterName) {
            this.handleEndTurn(roomId);
        }
    }

    private startPlayerTurn(roomId: string) {
        const nextPlayer = this.turnService.nextTurn(roomId);
        if (!nextPlayer) return;

        this.server.to(roomId).emit(TurnEvents.NextTurnCountdown, { nextPlayer });

        this.turnService.startPlayerTurn(
            roomId,
            () => this.startTurn(roomId),
            () => this.timeoutTurn(roomId)
        );
    }

    private startTurn(roomId: string) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return;

        this.server.to(roomId).emit(TurnEvents.StartTurn);
        this.eventEmitter.emit(GameStatsEvents.NewTurn, roomId);


        if (game.currPlayer?.isVirtual) {
            this.eventEmitter.emit(TurnEvents.VirtualPlayerTurnStarted, { roomId, game, virtualPlayer: game.currPlayer as VirtualPlayer });
        }

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: LogType.TurnStart,
            globalType: LogType.GameLog
        });
    }

    private timeoutTurn(roomId: string) {
        this.server.to(roomId).emit(TurnEvents.TimerEnd);
        const game = this.roomsService.findGameByRoomId(roomId);
        if (game?.currPlayer?.isVirtual) {
            this.handleEndTurn(roomId);
        }
    }

    private dropFlag(player: Player, roomId: string, game: Game) {
        const tile = this.gameService.dropFlag(game, player);
        if (!tile) return;
        this.server.to(roomId).emit(GameEvents.FlagDropped, {
            position: tile.position,
            message: `${player.character.characterName} has dropped the flag!`
        });

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [player.character.characterName],
            type: LogType.FlagDropped,
            globalType: LogType.GameLog
        });
    }

    private handlePendingFlagRequest(roomId: string) {
        const players = this.flagTransferService.getPlayersOfRequest(roomId);
        if (!players) return;

        const { from, to } = players;
        const game = this.roomsService.findGameByRoomId(roomId);

        const requester = this.roomsService.findPlayer(game, from);
        if (requester) {
            this.server.to(requester.socketId).emit(
                ActionEvents.RefuseFlagTransfer,
                `${to} n'a pas répondu à temps. Demande annulée.`
            );
        }


        this.flagTransferService.clearRequest(roomId);
    }
}
