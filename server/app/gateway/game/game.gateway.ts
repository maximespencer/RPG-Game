import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { teamOfPlayer } from '@app/services/stats-state/stats-state.service';
import { AccountIdentity, AuthService } from '@app/services/auth/auth.service';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { DropInDropOutService, DropInResult } from '@app/services/drop-in-drop-out/drop-in-drop-out.service';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { TimerService } from '@app/services/timer/timer.service';
import { TurnService } from '@app/services/turn/turn.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { GameType } from '@common/enums/game-type.enum';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ATTRIBUTES_BONUS_VALUE, ATTRIBUTES_DEFAULT_VALUE } from '@common/constants/game.consts';
import { SPACESHIP_BONUS_MOVES } from '@common/constants/tile-cost-consts';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { DropInAccepted } from '@common/interfaces/drop-in-accepted.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Inject } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { ConnectedSocket, MessageBody, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { flagTransferRefusal, FlagTransferRefusalReason } from '@common/interfaces/flag-transfer-refusal.interface';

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
    @Inject(TimerService) private readonly timerService: TimerService;
    @Inject(SocketManagerService) private readonly socketManager: SocketManagerService;
    @Inject(UserStatisticsService) private readonly userStatisticsService: UserStatisticsService;
    @Inject(WalletService) private readonly walletService: WalletService;
    @Inject(AuthService) private readonly authService: AuthService;
    @Inject(GameAccessService) private readonly gameAccessService: GameAccessService;
    @Inject(EntryFeeService) private readonly entryFeeService: EntryFeeService;
    private readonly roomsChangingTurn = new Set<string>();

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

        this.server.emit(WaitingRoomEvents.GamesChanged);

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
    handleEndTurn(@MessageBody() roomId: string, @ConnectedSocket() client?: Socket) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game || this.roomsChangingTurn.has(roomId)) return;
        // A delayed TimerEnd response from the previous client must never end
        // the player who has since received the turn.
        if (client && game.currPlayer?.socketId !== client.id) return;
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
        // isActive: a player who already left (abandon, then disconnect) must not leave twice.
        const player = game.players.find((playerItem) => playerItem.isActive && playerItem.socketId === socketId);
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
                    this.server.to(receiver.socketId).emit(ActionEvents.RefuseFlagTransfer, flagTransferRefusal(FlagTransferRefusalReason.Abandoned, from));
            } else if (abandoningId === to) {
                const requester = this.roomsService.findPlayer(game, from);
                if (requester)
                    this.server.to(requester.socketId).emit(ActionEvents.RefuseFlagTransfer, flagTransferRefusal(FlagTransferRefusalReason.Abandoned, to));
            }

            this.flagTransferService.clearRequest(roomId);
            player.isFrozen = false;
            game.players.forEach((gamePlayer) => (gamePlayer.isFrozen = false));
        }

        if (game.gameMode === GameType.Ctf) {
            this.dropFlag(player, roomId, game);
        }

        this.disableDebug(player, game, client, roomId);
        this.removePlayerFromBoard(player, game);
        this.dropInDropOutService.dropOut(game, player, client.data?.userId);
        const winningCombat = this.handleCombatAbandoned(player, roomId, game);
        // Otherwise the socket keeps hearing this game's events from wherever it goes next.
        this.socketManager.leaveRoom(client, roomId);

        this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);

        this.server.to(client.id).emit(GameEvents.AbandonGame, 'Tu as abandonné la partie.');
        this.eventEmitter.emit(GameStatsEvents.PlayerQuit, roomId, player.playerId);

        if (this.endGameAfterAbandon(game, winningCombat)) return;

        this.broadcastJoinableGames();
        this.server.to(roomId).emit(WaitingRoomEvents.GameAccessible);
        // The leaver's turn is over; anyone else's turn just goes on.
        if (wasCurrentPlayer) this.startPlayerTurn(roomId);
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
    async handleDropIn(
        @ConnectedSocket() client: Socket,
        @MessageBody() data: { roomId: string; player?: Player | null; blockWarningToken?: string },
    ) {
        const userId: string | undefined = client.data?.userId;
        if (!userId) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);

        // Before every other check, so none of them can go stale while the account is read.
        const identity = await this.findDropInIdentity(userId, data);
        if (typeof identity === 'string') return this.emitError(client, SocketErrorCode.INVALID_DATA, identity);

        const game = this.roomsService.findGameByRoomId(data?.roomId);
        if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

        if (!(await this.gameAccessService.canAccess(game, userId))) {
            return this.emitAccessDenied(client, game);
        }

        if (await this.gameAccessService.warnBeforeEntry(client, game, GameEvents.DropIn, data)) return;
        const isAlreadyPlaying = this.roomsService.findWaitingGameBySocketId(client.id) || this.roomsService.findStartedGameBySocketId(client.id);
        if (isAlreadyPlaying) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AlreadyInGame);

        const seating = await this.seatPayingPlayer(client, game, data.player, identity);
        if (!seating) return;
        const { player, isReturning, needsCharacter, error } = seating;
        if (error?.code === SocketErrorCode.GAME_LOCKED) return client.emit(WaitingRoomEvents.GameInaccessible, error.message);
        if (error) return this.emitError(client, error.code, error.message);
        if (needsCharacter) return client.emit(GameEvents.DropInNeedsCharacter, { roomId: game.roomId, maxPlayers: game.maxPlayers });

        this.userStatisticsService.joinStartedGame(game.roomId, userId, player.playerId, client.id);
        client.join(game.roomId);
        // The turn events already sent went to the room before this client was in it.
        const accepted: DropInAccepted = { game, player, isTurnStarting: this.roomsChangingTurn.has(game.roomId) };
        client.emit(GameEvents.DropInAccepted, accepted);

        this.server.to(game.roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
        this.server.to(game.roomId).emit(GameEvents.BoardUpdated, game.board);
        if (game.teams) this.server.to(game.roomId).emit(GameEvents.TeamsUpdated, game.teams);
        this.eventEmitter.emit(GameStatsEvents.PlayerJoined, game.roomId, player, isReturning, teamOfPlayer(game, player.playerId));

        this.broadcastJoinableGames();
        if (!this.roomsService.canDropIn(game)) {
            const playingSockets = game.players.filter((gamePlayer) => gamePlayer.isActive).map((gamePlayer) => gamePlayer.socketId);
            this.server.to(game.roomId).except(playingSockets).emit(WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
        }
    }

    /**
     * Seats [incoming] once paid: a newcomer pays the entry fee once for the whole game (with their
     * character), someone coming back already did. The fee is given back when no seat was taken. Null
     * (the client already told why) when the player could not pay.
     */
    private async emitAccessDenied(client: Socket, game: Game): Promise<void> {
        if (await this.gameAccessService.blockedFrom(game, client.data.userId)) {
            this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages);
        } else {
            this.emitError(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
        }
    }

    private async seatPayingPlayer(client: Socket, game: Game, incoming: Player | null | undefined, identity: AccountIdentity) {
        const userId: string = client.data.userId;
        const entryFee = incoming && !this.entryFeeService.hasPaid(game.roomId, userId) ? (game.entryFee ?? 0) : 0;
        const refusal = await this.entryFeeService.debit(userId, entryFee);
        if (refusal) return void this.emitError(client, refusal.code, refusal.message);

        if (!(await this.gameAccessService.canAccess(game, userId))) {
            await this.entryFeeService.refund(userId, entryFee);
            this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages);
            return null;
        }
        if (await this.gameAccessService.warnBeforeEntry(client, game, GameEvents.DropIn, { roomId: game.roomId, player: incoming })) {
            await this.entryFeeService.refund(userId, entryFee);
            return null;
        }
        // Checked again: the game or this socket may have moved on during the debit.
        const isStale =
            this.roomsService.findGameByRoomId(game.roomId) !== game ||
            !!this.roomsService.findStartedGameBySocketId(client.id) ||
            (entryFee > 0 && this.entryFeeService.hasPaid(game.roomId, userId));
        const result: DropInResult = isStale
            ? { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.AlreadyInGame } }
            : this.dropInDropOutService.dropIn(game, incoming ?? null, client.id, userId, identity);

        if (!result.player) await this.entryFeeService.refund(userId, entryFee);
        else if (entryFee > 0) this.entryFeeService.recordPayment(game.roomId, userId, result.player.playerId, entryFee);
        return result;
    }

    // What a drop-in player is shown as (avatar, username color), as on create/join; or why they may not drop in.
    private async findDropInIdentity(userId: string, data: { player?: Player | null } | undefined): Promise<AccountIdentity | Messages> {
        if (!(await this.ownsSelectedAvatar(userId, data))) return Messages.AvatarNotOwned;
        try {
            return await this.authService.getAccountIdentity(userId);
        } catch {
            return Messages.ProfileUnavailable;
        }
    }

    // Exclusive avatars are sold in the boutique: only the accounts that bought one may play it.
    private async ownsSelectedAvatar(userId: string, data: { player?: Player | null } | undefined): Promise<boolean> {
        try {
            return await this.walletService.ownsAvatar(userId, data?.player?.character?.avatarSelected?.avatar);
        } catch {
            return false;
        }
    }

    // [winnerPlayerIds]: the players still in it, who win it in their stats.
    private terminateGame(game: Game, message: string, winnerPlayerIds: string[]) {
        const { roomId } = game;
        // Notify before removing sockets from the Socket.IO room. Deleting the
        // game data alone does not stop its interval or room broadcasts.
        this.server.to(roomId).emit(GameEvents.GameTerminated, message);
        this.timerService.stopTimer(roomId);
        this.roomsChangingTurn.delete(roomId);
        this.socketManager.removeAllClients(roomId);
        this.userStatisticsService.abortGame(game, winnerPlayerIds);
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
    }

    /**
     * Ends the game when only bots are left (on the spot), or when a single player is left with
     * nobody to play against (told why the game stops). A last human still playing bots goes on.
     */
    private endGameIfNotEnoughPlayers(game: Game): boolean {
        const activePlayers = game.players.filter((gamePlayer) => gamePlayer.isActive);
        const activeHumans = activePlayers.filter((gamePlayer) => !gamePlayer.isVirtual);
        const hasHuman = activeHumans.length > 0;
        if (hasHuman && activePlayers.length > 1) return false;

        const lastPlayerIds = activeHumans.map((gamePlayer) => gamePlayer.playerId);
        this.terminateGame(game, hasHuman ? Messages.LastPlayerRemaining : Messages.AbandonGame, lastPlayerIds);
        this.broadcastJoinableGames();
        return true;
    }

    private broadcastJoinableGames(): void {
        this.server.emit(WaitingRoomEvents.GamesChanged);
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

    // Returns the combat when the opponent's victory is the one that wins them the game.
    private handleCombatAbandoned(player: Player, roomId: string, game: Game): Combat | null {
        const combat = this.combatCoordinator.forceEndCombatOnAbandon(player.character.characterName, roomId);
        if (!combat) return null;

        const end = this.combatCoordinator.handleCombatEnd(combat, game.board);
        this.eventEmitter.emit(
            GameStatsEvents.CombatDone,
            roomId,
            combat.winner?.character.characterName,
            combat.attacker.player.playerId,
            combat.defender.player.playerId,
        );

        if (this.combatCoordinator.handleCombatRoundEnd(combat)) return combat;

        this.server.to(roomId).emit(CombatEvents.CombatEnded, {
            combat,
            winner: combat.winner,
            board: end.updatedBoard,
            players: end.updatedPlayers,
            roomId,
        });

        this.combatCoordinator.deleteCombatBoard(combat);
        // Before any change of turn: it is only for the bot whose turn the combat interrupted.
        void this.combatCoordinator.handleVirtualPlayerCombatEnd(combat);

        if (game.currPlayer.character.characterName === player.character.characterName) {
            this.handleEndTurn(roomId);
        }
        return null;
    }

    private endGameAfterAbandon(game: Game, winningCombat: Combat | null): boolean {
        if (this.endGameIfNotEnoughPlayers(game)) return true;
        if (winningCombat) void this.endWonGame(game, winningCombat);
        return !!winningCombat;
    }

    // The victory itself is already in the stats (CombatDone).
    private async endWonGame(game: Game, combat: Combat): Promise<void> {
        const { roomId } = game;
        try {
            await this.userStatisticsService.completeGame(game, [combat.winner.playerId]);
        } catch {
            // Already logged; the game is won either way.
        }
        this.server.to(roomId).emit(CombatEvents.GameOver, {
            winner: combat.winner.character.characterName,
            roomId,
            board: game.board,
        });
        this.eventEmitter.emit(GameStatsEvents.GameEndedTime, roomId, new Date());
        this.combatCoordinator.cleanupAfterGameEnd(combat);
        this.broadcastJoinableGames();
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
    }

    private handlePendingFlagRequest(roomId: string) {
        const players = this.flagTransferService.getPlayersOfRequest(roomId);
        if (!players) return;

        const { from, to } = players;
        const game = this.roomsService.findGameByRoomId(roomId);

        const requester = this.roomsService.findPlayer(game, from);
        if (requester) {
            this.server.to(requester.socketId).emit(ActionEvents.RefuseFlagTransfer, flagTransferRefusal(FlagTransferRefusalReason.TimedOut, to));
        }

        this.flagTransferService.clearRequest(roomId);
    }
}
