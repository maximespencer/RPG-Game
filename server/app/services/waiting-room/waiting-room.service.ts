import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Injectable } from '@nestjs/common';
import { Socket } from 'socket.io';

@Injectable()
export class WaitingRoomService {

  constructor(
    private readonly roomsService: RoomsService,
  ) {}

  kickPlayer(client: Socket, roomId: string, targetPlayerId: string) {
    const game = this.roomsService.findGameByRoomId(roomId);
    if (!game) return { error: { code: SocketErrorCode.GAME_NOT_FOUND, message: Messages.GameNotFound } };

    if (game.players[0].socketId !== client.id)
      return { error: { code: SocketErrorCode.NOT_ORGANIZER, message: Messages.NotOrganizer } };

    const targetPlayer = game.players.find(player => player.playerId === targetPlayerId);
    if (!targetPlayer) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.PlayerNotFound } };
    if (targetPlayer.isOrganizer) return { error: { code: SocketErrorCode.INVALID_DATA, message: Messages.CannotKickOrganizer } };

    if (targetPlayer.isVirtual) {
      const bot = this.roomsService.removeBot(roomId, targetPlayerId);
      return { updatedGame: game, targetPlayer: bot };
    }

    const updatedGame = this.roomsService.removePlayer(roomId, targetPlayer.socketId);
    return { updatedGame, targetPlayer };
  }

  playerQuit(roomId: string, socketId: string) {
    const room = this.roomsService.findGameByRoomId(roomId);
    const quittingPlayer = room?.players.find(player => player.socketId === socketId);
    if (!quittingPlayer) return;

    if (quittingPlayer.isOrganizer) return { isOrganizer: true };

    const updatedGame = this.roomsService.removePlayer(roomId, socketId);
    return { updatedGame };
  }

  organizerQuit(roomId: string, socketId: string) {
    const room = this.roomsService.findGameByRoomId(roomId);
    const quittingPlayer = room?.players.find(player => player.socketId === socketId);

    if (!quittingPlayer || !quittingPlayer.isOrganizer) return;
    this.roomsService.deleteGame(roomId);
  }
}
