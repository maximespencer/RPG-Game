import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { GameType } from '@common/enums/game-type.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';


@WebSocketGateway({ cors: true })
export class MovementGateway {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly roomsService: RoomsService,
    private readonly gameService: GameService,
    private readonly eventEmitter: EventEmitter2,
    private readonly userStatisticsService: UserStatisticsService,
  ) {}

  @SubscribeMessage(MovementEvents.PlayerMoved)
  async handleMoveRequest(@MessageBody() data: { roomId: string, newPosition: Vec2, moveType: MoveType }) {
    const { roomId, newPosition, moveType } = data;
    const game = this.roomsService.findGameByRoomId(roomId);

    if (!game || game.currPlayer.isFrozen) return;
    this.takeFlag(game, roomId, newPosition);

    if (moveType === MoveType.Riding) {
      this.gameService.handleMoveRide(game, newPosition);
    } else {
      this.gameService.updatePosition(game, newPosition);
    }

    const board: GameBoard = game.board;
    this.server.to(roomId).emit(MovementEvents.CurrPlayerMoved, { board, newPosition, moveType });
    this.eventEmitter.emit(GameStatsEvents.TileVisited, roomId, newPosition, game.currPlayer.playerId);

    if (moveType === MoveType.Teleportation) {
      const startPosition = this.findTeleportationPairCoords(board, newPosition);

      this.eventEmitter.emit(GameStatsEvents.FlagHolder, roomId, game.currPlayer.playerId);
      this.server.to(roomId).emit(ChatEvents.SendLog, {
        mentionedPlayers: [game.currPlayer.character.characterName],
        type: LogType.Teleportation,
        globalType: LogType.ActionLog,
        data: [this.formatBoardCoords(game, startPosition), this.formatBoardCoords(game, newPosition)],
      });
    }
    await this.handleCtfVictoryCheck(game);
  }

  @SubscribeMessage(ActionEvents.UnboardSpaceShip)
  async handleUnboardRequest(@MessageBody() data: { roomId: string, newPosition: Vec2, moveType: MoveType }) {
    const { roomId, newPosition, moveType } = data;
    const game = this.roomsService.findGameByRoomId(roomId);

    if (!game) return;
    this.takeFlag(game, roomId, newPosition);

    this.gameService.updatePosition(game, newPosition);
    const board: GameBoard = game.board;
    this.server.to(roomId).emit(ActionEvents.UnboardedSpaceship, { board, newPosition, moveType });

    //checks if we unboard on a teleportation tile, send teleportation event
    const unboardingTile = this.gameService.findTileFromPosition(newPosition, game.board);
    const linkedTile = game.board.tiles.find(tile => tile.teleportationData?.sharedId === unboardingTile.teleportationData?.sharedId);
    if (unboardingTile.type === TileType.Teleportation)
      await this.handleMoveRequest({
        roomId,
        newPosition: linkedTile.position,
        moveType: MoveType.Teleportation
      });


    this.server.to(roomId).emit(ChatEvents.SendLog, {
      mentionedPlayers: [game.currPlayer.character.characterName],
      type: LogType.SpaceshipDisembark,
      globalType: LogType.ActionLog,
    });
  }

  private takeFlag(game: Game, roomId: string, newPosition: Vec2) {

    if (game.gameMode !== GameType.Ctf) return;
    const flagTile = game.board.tiles.find(
      (tileElement) => tileElement.items.some(item => item.type === ObjectType.Flag)
    );

    const onFlag = flagTile && flagTile.position.x === newPosition.x && flagTile.position.y === newPosition.y;
    if (!onFlag) return;
    const flag = flagTile.items.find(item => item.type === ObjectType.Flag);
    if (flag) flagTile.items.splice(flagTile.items.indexOf(flag));

    game.currPlayer.hasFlag = true;
    const playerHasFlag = this.roomsService.findPlayer(game, game.currPlayer.character.characterName);
    if (playerHasFlag) playerHasFlag.hasFlag = true;

    this.eventEmitter.emit(GameStatsEvents.FlagHolder, roomId, game.currPlayer.playerId);
    this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);

    this.server.to(roomId).emit(
      MovementEvents.TakeFlag,
      game.currPlayer,
    );

    this.server.to(roomId).emit(ChatEvents.SendLog, {
      mentionedPlayers: [game.currPlayer.character.characterName],
      type: LogType.FlagPickedUp,
      globalType: LogType.GameLog
    });
  }

  private async handleCtfVictoryCheck(game: Game): Promise<void> {
    if (game.gameMode !== GameType.Ctf || !game.currPlayer.hasFlag) return;

    const { position, initPosition } = game.currPlayer;

    const reachedStart =
      position.x === initPosition.x && position.y === initPosition.y;

    if (reachedStart) {
      const winningTeam = game.teams?.find((team) => team.members.some((player) => player.playerId === game.currPlayer.playerId));
      if (!winningTeam) return;

      await this.userStatisticsService.completeGame(game, winningTeam.members.map((player) => player.playerId));

      this.server.to(game.roomId).emit(GameEvents.GameOverCTF, game.currPlayer);
      this.roomsService.deleteGame(game.roomId);

      this.server.to(game.roomId).emit(ChatEvents.SendLog, {
        mentionedPlayers: ['all'],
        type: LogType.GameEnd,
        globalType: LogType.GameLog,
        data: [this.getActivePlayersName(game)],
      });
    }
  }

  private findTeleportationPairCoords(board: GameBoard, position: Vec2): Vec2 | undefined {
    const firstTile = board.tiles.find(
      (tile) => tile.position.x === position.x && tile.position.y === position.y
    );
    if (!firstTile || !firstTile.teleportationData) return;
    const sharedId = firstTile.teleportationData.sharedId;
    const otherTile = board.tiles.find(
      (tile) =>
        tile.teleportationData?.sharedId === sharedId &&
        (tile.position.x !== firstTile.position.x || tile.position.y !== firstTile.position.y)
    );

    return otherTile?.position;
  }

  /** Formats coords to start at 1,1 instead of 0,0 for easier readability */
  private formatBoardCoords(game: Game, position: Vec2): string {
    if (!position) return '(erreur)';
    const posX = position.x + 1;
    const posY = game.boardSize - position.y;
    return `(${posX}, ${posY})`;
  }

  private getActivePlayersName(game: Game): string {
    return game.players.filter((player) => player.isActive).map((player) => player.character.characterName).join(', ');
  }
}
