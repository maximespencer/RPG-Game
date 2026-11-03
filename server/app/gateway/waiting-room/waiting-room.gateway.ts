import { OnEvent } from '@nestjs/event-emitter';
import { AccountIdentity, AuthService } from '@app/services/auth/auth.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { ChatHistoryRepository } from '@app/services/chat-history/chat-history.repository';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { VirtualPlayerService } from '@app/services/virtual-player/virtual-player.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Inject } from '@nestjs/common';
import { OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway()
export class WaitingRoomGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  @Inject(UserStatisticsService) private readonly userStatisticsService: UserStatisticsService;
  @Inject(AuthService) private readonly authService: AuthService;
  @Inject(ChatHistoryRepository) private readonly chatHistory: ChatHistoryRepository;
  @Inject(WalletService) private readonly walletService: WalletService;
  @Inject(GameAccessService) private readonly gameAccessService: GameAccessService;
  @Inject(EntryFeeService) private readonly entryFeeService: EntryFeeService;

  constructor(
    private socketManager: SocketManagerService,
    private waitingRoomService: WaitingRoomService,
    private characterFormService: CharacterFormService,
    private roomsService: RoomsService,
    private virtualPlayerService: VirtualPlayerService,
  ) {}

  afterInit() {
    this.socketManager.setServer(this.server);
    // A game deleted anywhere (a win ends it from the combat or movement code) leaves the lists.
    this.roomsService.deletedRooms.subscribe(() => this.broadcastUnlockedGames());
  }

  @SubscribeMessage(WaitingRoomEvents.CreateGame)
  async handleCreateGame(client: Socket, data: { selectedMap: Map, player: Player, access?: GameAccess, entryFee?: number }) {
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);

    const access = data?.access ?? GameAccess.Public;
    if (!Object.values(GameAccess).includes(access)) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.InvalidData);

    const entryFee = WaitingRoomGateway.parseEntryFee(data?.entryFee);
    if (entryFee === null) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.InvalidEntryFee);

    const map = await this.characterFormService.findPlayableMap(data?.selectedMap?._id, client.data.userId);
    if (!map) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.MapUnavailable);

    const identity = await this.findIdentity(client);
    if (!identity) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.ProfileUnavailable);

    if (!(await this.ownsSelectedAvatar(client, data?.player))) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AvatarNotOwned);

    // Checked after the await so two quick CreateGame from one socket cannot both get through.
    if (this.isInWaitingRoom(client)) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AlreadyInWaitingRoom);

    const game = await this.createPaidGame(client, { map, player: data.player, identity, access, entryFee });
    if (!game) return;

    this.userStatisticsService.registerParticipant(game.roomId, client.data.userId, data.player.playerId, client.id);

    this.enterGameChannel(client, game.roomId);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.NewGameCreated, game);
    this.emitPlayersAndAvatars(game);
    this.broadcastUnlockedGames();
  }

  // Logging out or closing the app drops the socket without a PlayerQuit: without this, the player
  // stays in the room and, for an organizer, the others never learn the room is gone.
  handleDisconnect(client: Socket) {
    const game = this.roomsService.findWaitingGameBySocketId(client.id);
    if (game) this.handlePlayerQuit(client, { roomId: game.roomId });
  }

  // Preflight does not join a channel, reserve a seat, or charge an entry fee.
  @SubscribeMessage(WaitingRoomEvents.CheckGameEntry)
  handleCheckGameEntry(client: Socket, data: { roomId: string; blockWarningToken?: string }): Promise<void> {
    return this.gameAccessService.checkEntry(client, data);
  }

  @SubscribeMessage(WaitingRoomEvents.JoinRoom)
  async handlePreJoinRoom(client: Socket, input: string | { roomId: string; blockWarningToken?: string }) {
    const data = typeof input === 'string' ? { roomId: input } : input;
    const roomId = data?.roomId;
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);

    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    if (!(await this.gameAccessService.canAccess(game, client.data.userId))) {
      return await this.gameAccessService.blockedFrom(game, client.data.userId)
          ? this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages)
          : this.emitError(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
    }

    if (await this.gameAccessService.warnBeforeEntry(client, game, WaitingRoomEvents.JoinRoom, data)) return;
    this.enterGameChannel(client, game.roomId);
  }

  @SubscribeMessage(WaitingRoomEvents.JoinGame)
  async handleJoinGame(client: Socket, data: { roomId: string, player: Player, blockWarningToken?: string }) {
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);

    // Before every other check, so none of them can go stale while the profile is read.
    const identity = await this.findIdentity(client);
    if (!identity) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.ProfileUnavailable);

    if (!(await this.ownsSelectedAvatar(client, data?.player))) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AvatarNotOwned);

    const game = this.roomsService.findGameByRoomId(data.roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    // Disconnect cleanup and removePlayer both assume one socket is one player in at most one room.
    if (this.isInWaitingRoom(client)) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AlreadyInWaitingRoom);

    if (this.userStatisticsService.hasParticipant(data.roomId, client.data.userId)) {
      return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.DuplicatePlayer);
    }

    if (!(await this.gameAccessService.canAccess(game, client.data.userId))) {
      return await this.gameAccessService.blockedFrom(game, client.data.userId)
          ? this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages)
          : this.emitError(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
    }

    if (await this.gameAccessService.warnBeforeEntry(client, game, WaitingRoomEvents.JoinGame, data)) return;
    if (game.isLocked) return this.socketManager.emitToSocket(client, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);

    // Paid before entering the waiting room; everything checked above may have changed during the debit.
    const entryFee = game.entryFee ?? 0;
    const debitRefusal = await this.entryFeeService.debit(client.data.userId, entryFee);
    if (debitRefusal) return this.emitError(client, debitRefusal.code, debitRefusal.message);
    if (!(await this.recheckPaidEntry(client, game, data, entryFee))) return;
    const refusal = this.joinRefusalAfterDebit(client, game);
    if (refusal) {
      await this.entryFeeService.refund(client.data.userId, entryFee);
      return refusal();
    }

    const { updatedGame, error } = this.characterFormService.joinGame(client, data.roomId, data.player, game, identity);

    if (error) {
      await this.entryFeeService.refund(client.data.userId, entryFee);
      return this.emitError(client, error.code, error.message);
    }

    this.entryFeeService.recordPayment(updatedGame.roomId, client.data.userId, data.player.playerId, entryFee);
    this.userStatisticsService.registerParticipant(updatedGame.roomId, client.data.userId, data.player.playerId, client.id);

    this.lockGame(updatedGame);
    this.enterGameChannel(client, updatedGame.roomId);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.JoinedGame, updatedGame);
    this.emitPlayersAndAvatars(updatedGame);
    this.broadcastUnlockedGames();
  }

  @SubscribeMessage(WaitingRoomEvents.JoinBot)
  handleJoinBot(client: Socket, data: { roomId: string, profile: ProfileType }) {
    const game = this.roomsService.findGameByRoomId(data.roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    const isOrganizer = game.players.some((player) => player.isOrganizer && player.socketId === client.id);
    if (!isOrganizer) return this.emitError(client, SocketErrorCode.NOT_ORGANIZER, Messages.NotOrganizer);
    if (game.isLocked) return this.socketManager.emitToSocket(client, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);

    const bot = this.virtualPlayerService.createVirtualPlayer(game.roomId, data.profile);
    if (!bot) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.NoBotAvatarOrNameAvailable);

    this.lockGame(game);
    this.emitPlayersAndAvatars(game);
    this.broadcastUnlockedGames();
  }

  // The organizer decides before the start; the game keeps that choice to the end.
  @SubscribeMessage(WaitingRoomEvents.SetDropInDropOut)
  handleSetDropInDropOut(client: Socket, data: { roomId: string, enabled: boolean }) {
    const game = this.roomsService.findGameByRoomId(data?.roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    const isOrganizer = game.players.some((player) => player.isOrganizer && player.socketId === client.id);
    if (!isOrganizer) return this.emitError(client, SocketErrorCode.NOT_ORGANIZER, Messages.NotOrganizer);

    if (game.hasStarted) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.DropInDropOutLocked);

    game.isDropInDropOut = data.enabled === true;
    this.socketManager.emitToRoom(game.roomId, WaitingRoomEvents.DropInDropOutUpdated, game.isDropInDropOut);
    this.broadcastUnlockedGames();
  }

  @SubscribeMessage(WaitingRoomEvents.KickPlayer)
  handleKickPlayer(client: Socket, data: { roomId: string, targetPlayerId: string }) {
    const { updatedGame, targetPlayer, error } = this.waitingRoomService.kickPlayer(client, data.roomId, data.targetPlayerId);
    if (error) return this.emitError(client, error.code, error.message);

    this.userStatisticsService.removeWaitingParticipant(data.roomId, targetPlayer.playerId);
    if (!targetPlayer.isVirtual) void this.entryFeeService.refundPlayer(data.roomId, targetPlayer.playerId);

    if (!targetPlayer.isVirtual && targetPlayer.socketId) {
      const targetSocket = this.socketManager.getSocketById(targetPlayer.socketId);
      this.socketManager.notifyClient(targetPlayer.socketId, WaitingRoomEvents.KickedPlayer, Messages.PlayerKicked);
      this.socketManager.leaveRoom(targetSocket, data.roomId);
    }

    this.emitPlayersAndAvatars(updatedGame);
    this.broadcastUnlockedGames();
    this.emitGameUnlocked(data.roomId);
  }


  @SubscribeMessage(WaitingRoomEvents.PlayerQuit)
  handlePlayerQuit(client: Socket, data: { roomId: string }) {
    const socketId = client.id;
    const room = this.roomsService.findGameByRoomId(data.roomId);
    const quittingPlayer = room?.players?.find((player) => player.socketId === socketId);
    const result = this.waitingRoomService.playerQuit(data.roomId, socketId);

    if (!result) return;

    if (quittingPlayer) this.userStatisticsService.removeWaitingParticipant(data.roomId, quittingPlayer.playerId);
    // Only the waiting room gives the entry fee back: once started, it stays in the pot.
    if (quittingPlayer && !room.hasStarted && !result.isOrganizer) void this.entryFeeService.refundPlayer(data.roomId, quittingPlayer.playerId);

    const { isOrganizer, updatedGame } = result;

    if (isOrganizer) {
      this.organizerQuit(client, { roomId: data.roomId });
      return;
    }

    this.socketManager.leaveRoom(client, data.roomId);
    this.emitPlayersAndAvatars(updatedGame);
    this.broadcastUnlockedGames();
    this.emitGameUnlocked(data.roomId);
  }

  @SubscribeMessage(WaitingRoomEvents.GetPlayers)
  async handleGetPlayers(client: Socket, roomId: string) {
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    if (!(await this.gameAccessService.canAccess(game, client.data.userId))) {
      return await this.gameAccessService.blockedFrom(game, client.data.userId)
          ? this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages)
          : this.emitError(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
    }
    this.socketManager.emitToSocket(client, WaitingRoomEvents.PlayersUpdated, game.players);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.DropInDropOutUpdated, !!game.isDropInDropOut);
  }

  @SubscribeMessage(WaitingRoomEvents.GetUnlockedGames)
  async handleGetUnlockedGames(client: Socket) {
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);
    const games = await this.gameAccessService.getVisibleJoinableGames(client.data.userId);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.UnlockedGamesList, games);
  }

  @SubscribeMessage(WaitingRoomEvents.GetAvailableAvatars)
  async handleGetAvailableAvatars(client: Socket, roomId: string) {
    if (!this.isAuthenticated(client)) return this.emitError(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    if (!(await this.gameAccessService.canAccess(game, client.data.userId))) {
      return await this.gameAccessService.blockedFrom(game, client.data.userId)
          ? this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages)
          : this.emitError(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
    }
    this.socketManager.emitToSocket(client, WaitingRoomEvents.AvailableAvatarsList, game.availableAvatars);
  }

  @SubscribeMessage('blockedEntryCancelled')
  handleBlockedEntryCancelled(client: Socket, data: { roomId: string }): void {
    if (client.data.blockChallenge?.roomId !== data?.roomId) return;
    delete client.data.blockChallenge;
    this.emitError(client, SocketErrorCode.ENTRY_CANCELLED, 'join.entryCancelled' as Messages);
  }

  @OnEvent('blocks.changed')
  onBlocksChanged(): void { this.broadcastUnlockedGames(); }

  private async recheckPaidEntry(client: Socket, game: Game, data: { roomId: string; player: Player }, entryFee: number): Promise<boolean> {
    if (!(await this.gameAccessService.canAccess(game, client.data.userId))) {
      await this.entryFeeService.refund(client.data.userId, entryFee);
      this.emitError(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages);
      return false;
    }
    if (await this.gameAccessService.warnBeforeEntry(client, game, WaitingRoomEvents.JoinGame, data)) {
      await this.entryFeeService.refund(client.data.userId, entryFee);
      return false;
    }
    return true;
  }

  private organizerQuit(client: Socket, data: { roomId: string }) {
    const socketId = client.id;
    const hasStarted = !!this.roomsService.findGameByRoomId(data.roomId)?.hasStarted;
    this.waitingRoomService.organizerQuit(data.roomId, socketId);
    // Cancelling a waiting room has no statistics page: its persistent chat has reached the end
    // of its lifecycle and can be removed immediately.
    void this.chatHistory.deleteGameChannel(data.roomId).catch(() => undefined);
    // A game cancelled before its start gives everyone their entry fee back, the organizer included.
    if (!hasStarted) void this.entryFeeService.refundRoom(data.roomId);
    this.userStatisticsService.cancelGame(data.roomId);
    // Only the others are told: the organizer is the one leaving, and hearing it flashed an error on its screen.
    this.socketManager.emitToRoomExcept(data.roomId, [socketId], WaitingRoomEvents.OrganizerLeft, Messages.OrganizerLeft);
    this.socketManager.removeAllClients(data.roomId);

    this.socketManager.emitToRoom(data.roomId, WaitingRoomEvents.PlayersUpdated, []);
    this.broadcastUnlockedGames();
  }

  private async findIdentity(client: Socket): Promise<AccountIdentity | null> {
    try {
      return await this.authService.getAccountIdentity(client.data.userId);
    } catch {
      return null;
    }
  }

  // Exclusive avatars are sold in the boutique: only the accounts that bought one may play it.
  private async ownsSelectedAvatar(client: Socket, player: Player | undefined): Promise<boolean> {
    try {
      return await this.walletService.ownsAvatar(client.data.userId, player?.character?.avatarSelected?.avatar);
    } catch {
      return false;
    }
  }

  // A free game when none is sent; null for anything but a whole number of coins, 0 or more.
  private static parseEntryFee(entryFee: number | undefined): number | null {
    const parsed = entryFee ?? 0;
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  /**
   * The organizer pays like everyone else, which also keeps the price within their own balance; the
   * fee is given back when the game cannot be created. Null (the client already told why) on failure.
   */
  private async createPaidGame(
    client: Socket,
    { map, player, identity, access, entryFee }: { map: Map, player: Player, identity: AccountIdentity, access: GameAccess, entryFee: number },
  ): Promise<Game | null> {
    const debitRefusal = await this.entryFeeService.debit(client.data.userId, entryFee);
    if (debitRefusal) {
      this.emitError(client, debitRefusal.code, debitRefusal.message);
      return null;
    }

    // Checked again: a second CreateGame from this socket may have gone through during the debit.
    const { game, error } = this.isInWaitingRoom(client)
      ? { game: undefined, error: { code: SocketErrorCode.INVALID_DATA, message: Messages.AlreadyInWaitingRoom } }
      : this.characterFormService.createGame(client, map, player, identity, access);
    if (error) {
      await this.entryFeeService.refund(client.data.userId, entryFee);
      this.emitError(client, error.code, error.message);
      return null;
    }

    game.entryFee = entryFee;
    this.entryFeeService.recordPayment(game.roomId, client.data.userId, player.playerId, entryFee);
    return game;
  }

  // The checks of handleJoinGame that can go stale while the entry fee is debited: how to refuse, or null.
  private joinRefusalAfterDebit(client: Socket, game: Game): (() => void) | null {
    if (this.roomsService.findGameByRoomId(game.roomId) !== game) {
      return () => this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    }
    if (this.isInWaitingRoom(client)) return () => this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.AlreadyInWaitingRoom);
    if (this.userStatisticsService.hasParticipant(game.roomId, client.data.userId)) {
      return () => this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.DuplicatePlayer);
    }
    if (game.isLocked) return () => this.socketManager.emitToSocket(client, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
    return null;
  }

  // SessionPresenceService sets userId once the socket's access token checks out (JoinGeneralChannel),
  // which both clients send on every connection after login.
  private isAuthenticated(client: Socket): boolean {
    return !!client.data?.userId;
  }

  private isInWaitingRoom(client: Socket): boolean {
    return !!this.roomsService.findWaitingGameBySocketId(client.id);
  }

  private emitError(client: Socket, code: SocketErrorCode, message: string,) {
    const error: SocketError = { code, message };
    this.socketManager.emitToSocket(client, WaitingRoomEvents.Error, error);
  }

  // Only the sockets still on this room's character form need to hear it is full; the players inside
  // already know, and the rest of the server has nothing to do with this room.
  private lockGame(updatedGame: Game) {
    if (updatedGame.players.length >= updatedGame.maxPlayers) {
      updatedGame.isLocked = true;
      const playerSocketIds = updatedGame.players.map((player) => player.socketId).filter(Boolean);
      this.socketManager.emitToRoomExcept(updatedGame.roomId, playerSocketIds, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
    }
  }

  // A game's channel carries its players list, cancellation and chat. Opening a character form joins it,
  // and nothing leaves it when the form is abandoned: without this, a socket keeps receiving the rooms it
  // only browsed and reacts to their events as if they were its own room's.
  private enterGameChannel(client: Socket, roomId: string) {
    for (const channel of client.rooms ?? []) {
      if (channel === client.id || channel === roomId) continue;
      const game = this.roomsService.findGameByRoomId(channel);
      if (game && !game.players.some((player) => player.socketId === client.id)) this.socketManager.leaveRoom(client, channel);
    }
    this.socketManager.joinRoom(client, roomId);
  }

  private broadcastUnlockedGames(): void {
    this.socketManager.broadcast(WaitingRoomEvents.GamesChanged, undefined);
  }

  private emitPlayersAndAvatars(game: Game): void {
    this.socketManager.emitToRoom(game.roomId, WaitingRoomEvents.PlayersUpdated, game.players);
    this.socketManager.emitToRoom(game.roomId, WaitingRoomEvents.AvailableAvatarsList, game.availableAvatars);
  }

  private emitGameUnlocked(roomId: string): void {
    this.socketManager.emitToRoom(roomId, WaitingRoomEvents.GameAccessible);
  }
}
