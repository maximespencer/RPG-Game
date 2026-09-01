import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { VirtualPlayerService } from '@app/services/virtual-player/virtual-player.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway()
export class WaitingRoomGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  constructor(
    private socketManager: SocketManagerService,
    private waitingRoomService: WaitingRoomService,
    private characterFormService: CharacterFormService,
    private roomsService: RoomsService,
    private virtualPlayerService: VirtualPlayerService,
  ) {}

  afterInit() {
    this.socketManager.setServer(this.server);
  }

  @SubscribeMessage(WaitingRoomEvents.CreateGame)
  async handleCreateGame(client: Socket, data: { selectedMap: Map, player: Player }) {
    const { game, error } = this.characterFormService.createGame(client, data.selectedMap, data.player);

    if (error) return this.emitError(client, error.code, error.message);

    this.socketManager.joinRoom(client, game.roomId);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.NewGameCreated, game);
    this.emitPlayersAndAvatars(game);
    this.broadcastUnlockedGames();
  }

  @SubscribeMessage(WaitingRoomEvents.JoinRoom)
  async handlePreJoinRoom(client: Socket, roomId: string) {
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    this.socketManager.joinRoom(client, game.roomId);
  }

  @SubscribeMessage(WaitingRoomEvents.JoinGame)
  handleJoinGame(client: Socket, data: { roomId: string, player: Player }) {
    const game = this.roomsService.findGameByRoomId(data.roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    if (game.isLocked) return this.socketManager.emitToSocket(client, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);

    const { updatedGame, error } = this.characterFormService.joinGame(client, data.roomId, data.player, game);

    if (error) return this.emitError(client, error.code, error.message);

    this.lockGame(updatedGame, client);
    this.socketManager.joinRoom(client, updatedGame.roomId);
    this.emitPlayersAndAvatars(updatedGame);
    this.broadcastUnlockedGames();
  }

  @SubscribeMessage(WaitingRoomEvents.JoinBot)
  handleJoinBot(client: Socket, data: { roomId: string, profile: ProfileType }) {
    const game = this.roomsService.findGameByRoomId(data.roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);

    if (game.isLocked) return this.socketManager.emitToSocket(client, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);

    const bot = this.virtualPlayerService.createVirtualPlayer(game.roomId, data.profile);
    if (!bot) return this.emitError(client, SocketErrorCode.INVALID_DATA, Messages.NoBotAvatarOrNameAvailable);

    this.lockGame(game, client);
    this.emitPlayersAndAvatars(game);
    this.broadcastUnlockedGames();
  }

  @SubscribeMessage(WaitingRoomEvents.KickPlayer)
  handleKickPlayer(client: Socket, data: { roomId: string, targetPlayerId: string }) {
    const { updatedGame, targetPlayer, error } = this.waitingRoomService.kickPlayer(client, data.roomId, data.targetPlayerId);
    if (error) return this.emitError(client, error.code, error.message);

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
    const result = this.waitingRoomService.playerQuit(data.roomId, socketId);

    if (!result) return;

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
  handleGetPlayers(client: Socket, roomId: string) {
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.PlayersUpdated, game.players);
  }

  @SubscribeMessage(WaitingRoomEvents.GetUnlockedGames)
  handleGetUnlockedGames(client: Socket) {
    const games = this.roomsService.sendUnlockedGames();
    this.socketManager.emitToSocket(client, WaitingRoomEvents.UnlockedGamesList, games);
  }

  @SubscribeMessage(WaitingRoomEvents.GetAvailableAvatars)
  handleGetAvailableAvatars(client: Socket, roomId: string) {
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return this.emitError(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    this.socketManager.emitToSocket(client, WaitingRoomEvents.AvailableAvatarsList, game.availableAvatars);
  }

  private organizerQuit(client: Socket, data: { roomId: string }) {
    const socketId = client.id;
    this.waitingRoomService.organizerQuit(data.roomId, socketId);
    this.socketManager.emitToRoom(data.roomId, WaitingRoomEvents.OrganizerLeft,
      Messages.OrganizerLeft,
    );
    this.socketManager.removeAllClients(data.roomId);

    this.socketManager.emitToRoom(data.roomId, WaitingRoomEvents.PlayersUpdated, []);
    this.broadcastUnlockedGames();
  }

  private emitError(client: Socket, code: SocketErrorCode, message: string,) {
    const error: SocketError = { code, message };
    this.socketManager.emitToSocket(client, WaitingRoomEvents.Error, error);
  }

  private lockGame(updatedGame: Game, client: Socket) {
    if (updatedGame.players.length >= updatedGame.maxPlayers) {
      updatedGame.isLocked = true;
      this.socketManager.broadcastExcept(client.id, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
    }
  }

  private broadcastUnlockedGames(): void {
    const unlocked = this.roomsService.sendUnlockedGames();
    this.socketManager.broadcast(WaitingRoomEvents.UnlockedGamesUpdated, unlocked);
  }

  private emitPlayersAndAvatars(game: Game): void {
    this.socketManager.emitToRoom(game.roomId, WaitingRoomEvents.PlayersUpdated, game.players);
    this.socketManager.emitToRoom(game.roomId, WaitingRoomEvents.AvailableAvatarsList, game.availableAvatars);
  }

  private emitGameUnlocked(roomId: string): void {
    this.socketManager.emitToRoom(roomId, WaitingRoomEvents.GameAccessible);
  }
}
