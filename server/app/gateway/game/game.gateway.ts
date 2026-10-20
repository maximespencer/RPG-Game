import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { TimerService } from '@app/services/timer/timer.service';
import { TurnService } from '@app/services/turn/turn.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { GameType } from '@common/enums/game-type.enum';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ATTRIBUTES_BONUS_VALUE, ATTRIBUTES_DEFAULT_VALUE } from '@common/constants/game.consts';
import { SPACESHIP_BONUS_MOVES } from '@common/constants/tile-cost-consts';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Inject } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class GameGateway {
    @WebSocketServer()
    server: Server;

    @Inject(GameService) private readonly gameService: GameService;
    @Inject(TurnService) private readonly turnService: TurnService;
    @Inject(RoomsService) private readonly roomsService: RoomsService;
    @Inject(FlagTransferService) private readonly flagTransferService: FlagTransferService;
    @Inject(EventEmitter2) private readonly eventEmitter: EventEmitter2;
    @Inject(CombatCoordinatorService) private readonly combatCoordinator: CombatCoordinatorService;
    @Inject(TimerService) private readonly timerService: TimerService;
    @Inject(SocketManagerService) private readonly socketManager: SocketManagerService;
    @Inject(UserStatisticsService) private readonly userStatisticsService: UserStatisticsService;
    private readonly roomsChangingTurn = new Set<string>();

    @SubscribeMessage(WaitingRoomEvents.StartGame)
    async handleStartGame(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
        const game = this.roomsService.findGameByRoomId(roomId);
        const isOrganizer = game?.players.some((player) => player.isOrganizer && player.socketId === client?.id);
        if (!client?.data?.userId || !isOrganizer) return;
        if (!this.roomsService.canStartGame(game)) return;

        game.isLocked = true;
        this.server.to(roomId).emit(WaitingRoomEvents.GameInaccessible, {
            message: Messages.GameStarted,
            roomId,
        });

        const unlocked = this.roomsService.sendUnlockedGames();
        this.server.emit(WaitingRoomEvents.UnlockedGamesUpdated, unlocked);

        await this.gameService.initGame(game.players, game.board);

        if (game.gameMode === GameType.Ctf) {
            game.teams = this.gameService.dividePlayers(game.players);
        }

        this.userStatisticsService.startGame(game);

        this.server.to(roomId).emit(GameEvents.GameInitialization, { game });
        this.eventEmitter.emit(GameStatsEvents.NewGameStart, game);

        this.startPlayerTurn(roomId);
    }

    @SubscribeMessage(TurnEvents.EndTurn)
    handleEndTurn(@MessageBody() roomId: string, @ConnectedSocket() client?: Socket) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game || this.roomsChangingTurn.has(roomId)) return;
        // A delayed TimerEnd response from the previous client must never end
        // the player who has since received the turn.
        if (client && game.currPlayer?.socketId !== client.id) return;
        const sanctuaryStates = this.gameService.checkSanctuaryStates(game, game.currPlayer);

        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, sanctuaryStates);
        const flagRequest = this.flagTransferService.getRequest(roomId);
        if (flagRequest) {
            this.handlePendingFlagRequest(roomId);
        }
        this.startPlayerTurn(roomId);
    }

    @OnEvent(TurnEvents.EndTurn)
    handleEndTurnEvent(data: { roomId: string; playerId?: string }) {
        const game = this.roomsService.findGameByRoomId(data.roomId);
        if (data.playerId && game?.currPlayer?.playerId !== data.playerId) return;
        this.handleEndTurn(data.roomId);
    }

    @SubscribeMessage(GameEvents.AbandonGame)
    handlePlayerAbandon(@ConnectedSocket() client: Socket, @MessageBody() data: { roomId: string }) {
        const { roomId } = data;
        const socketId = client.id;
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return;
        const player = game.players.find((playerItem) => playerItem.socketId === socketId);
        if (!player) return;
        const wasCurrentPlayer = game.currPlayer?.playerId === player.playerId;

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
                if (receiver)
                    this.server.to(receiver.socketId).emit(ActionEvents.RefuseFlagTransfer, `${from} a abandonné la partie. Demande annulée`);
            } else if (abandoningId === to) {
                const requester = this.roomsService.findPlayer(game, from);
                if (requester)
                    this.server.to(requester.socketId).emit(ActionEvents.RefuseFlagTransfer, `${to} a abandonné la partie. Demande annulée`);
            }

            this.flagTransferService.clearRequest(roomId);
            player.isFrozen = false;
            game.players.forEach((gamePlayer) => (gamePlayer.isFrozen = false));
        }

        if (game.gameMode === GameType.Ctf) {
            this.dropFlag(player, roomId, game);
        }

        this.disableDebug(player, game, client, roomId);
        this.gameService.resetSanctuariesForPlayer(game, player);
        this.removePlayerFromBoard(player, game);
        this.handleCombatAbandoned(player, roomId, game);
        this.socketManager.leaveRoom(client, roomId);

        this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, game.sanctuaryStates);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [player.character.characterName],
            type: LogType.PlayerAbandon,
            globalType: LogType.GameLog,
        });

        const activePlayers = game.players.filter((playerElement) => playerElement.isActive);
        const activeHumans = activePlayers.filter((humanPlayer) => !humanPlayer.isVirtual);
        if (activeHumans.length === 0) {
            this.terminateGame(roomId, Messages.AbandonGame);
        } else if (activePlayers.length === 1) {
            this.terminateGame(roomId, Messages.AbandonGame);
        } else if (wasCurrentPlayer) this.startPlayerTurn(roomId);

        this.server.to(client.id).emit(GameEvents.AbandonGame, 'Tu as abandonné la partie.');
        this.eventEmitter.emit(GameStatsEvents.PlayerQuit, roomId);
    }

    private terminateGame(roomId: string, message: string) {
        // Notify before removing sockets from the Socket.IO room. Deleting the
        // game data alone does not stop its interval or room broadcasts.
        this.server.to(roomId).emit(GameEvents.GameTerminated, message);
        this.timerService.stopTimer(roomId);
        this.roomsChangingTurn.delete(roomId);
        this.socketManager.removeAllClients(roomId);
        this.userStatisticsService.cancelGame(roomId);
        this.roomsService.deleteGame(roomId);
    }

    @SubscribeMessage(GameEvents.DebugMode)
    async handleDebugMode(@MessageBody() data: { roomId: string; newState: boolean }, @ConnectedSocket() client: Socket) {
        const game = this.roomsService.findGameByRoomId(data.roomId);
        if (!game) return;
        const requester = game.players.find((player) => player.socketId === client.id);
        if (!requester?.isOrganizer) return;
        game.isDebug = data.newState;
        client.broadcast.to(data.roomId).emit(GameEvents.DebugMode, { newState: data.newState });
        if (game.isDebug) {
            this.server.to(data.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [],
                type: LogType.DebugEnabled,
                globalType: LogType.DebugLog,
            });
        } else {
            this.server.to(data.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [],
                type: LogType.DebugDisabled,
                globalType: LogType.DebugLog,
            });
        }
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
            roomId,
        });

        this.combatCoordinator.deleteCombatBoard(combat);

        if (game.currPlayer.character.characterName === player.character.characterName) {
            this.handleEndTurn(roomId);
        }
    }

    private startPlayerTurn(roomId: string) {
        // Ending a turn can be requested concurrently by the timer, the active
        // client and a virtual player. Only the first request may advance the
        // current player and replace the room timer.
        if (this.roomsChangingTurn.has(roomId)) return;
        this.roomsChangingTurn.add(roomId);
        const nextPlayer = this.turnService.nextTurn(roomId);
        if (!nextPlayer) {
            this.roomsChangingTurn.delete(roomId);
            return;
        }

        this.server.to(roomId).emit(TurnEvents.NextTurnCountdown, { nextPlayer });

        this.turnService.startPlayerTurn(
            roomId,
            () => this.startTurn(roomId),
            () => this.timeoutTurn(roomId, nextPlayer.playerId),
        );
    }

    private startTurn(roomId: string) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) {
            this.roomsChangingTurn.delete(roomId);
            return;
        }

        this.roomsChangingTurn.delete(roomId);

        game.movesRemaining = game.currPlayer.character.bonusPlus2 === AttributeEnum.Speed ? ATTRIBUTES_BONUS_VALUE : ATTRIBUTES_DEFAULT_VALUE;
        const currentTile = game.board?.tiles?.find(
            (tile) => tile.position.x === game.currPlayer.position?.x && tile.position.y === game.currPlayer.position?.y,
        );
        game.bonusMovesRemaining = currentTile?.items.some((item) => item.type === ObjectType.Shuttle) ? SPACESHIP_BONUS_MOVES : 0;
        game.actionsRemaining = 1;
        this.server.to(roomId).emit(TurnEvents.StartTurn);
        this.server.to(roomId).emit(MovementEvents.MovementState, {
            roomId,
            playerId: game.currPlayer.playerId,
            movesRemaining: game.movesRemaining + game.bonusMovesRemaining,
            baseMovesRemaining: game.movesRemaining,
            bonusMovesRemaining: game.bonusMovesRemaining,
            board: game.board,
        });
        this.eventEmitter.emit(GameStatsEvents.NewTurn, roomId);

        if (game.currPlayer?.isVirtual) {
            this.eventEmitter.emit(TurnEvents.VirtualPlayerTurnStarted, { roomId, game, virtualPlayer: game.currPlayer as VirtualPlayer });
        }

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: LogType.TurnStart,
            globalType: LogType.GameLog,
        });
    }

    private timeoutTurn(roomId: string, playerId?: string) {
        this.server.to(roomId).emit(TurnEvents.TimerEnd);
        const game = this.roomsService.findGameByRoomId(roomId);
        if (playerId && game?.currPlayer?.playerId !== playerId) return;
        // The server owns the turn lifecycle. Relying on the active client to
        // echo EndTurn can freeze the whole room if a modal interaction is
        // open, the event is missed, or that client disconnects at 0 seconds.
        this.handleEndTurn(roomId);
    }

    private dropFlag(player: Player, roomId: string, game: Game) {
        const tile = this.gameService.dropFlag(game, player);
        if (!tile) return;
        this.server.to(roomId).emit(GameEvents.FlagDropped, {
            position: tile.position,
            message: `${player.character.characterName} has dropped the flag!`,
        });

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [player.character.characterName],
            type: LogType.FlagDropped,
            globalType: LogType.GameLog,
        });
    }

    private handlePendingFlagRequest(roomId: string) {
        const players = this.flagTransferService.getPlayersOfRequest(roomId);
        if (!players) return;

        const { from, to } = players;
        const game = this.roomsService.findGameByRoomId(roomId);

        const requester = this.roomsService.findPlayer(game, from);
        if (requester) {
            this.server.to(requester.socketId).emit(ActionEvents.RefuseFlagTransfer, `${to} n'a pas répondu à temps. Demande annulée.`);
        }

        this.flagTransferService.clearRequest(roomId);
    }
}
