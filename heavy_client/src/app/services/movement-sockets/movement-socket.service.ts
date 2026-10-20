import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MoveType } from '@common/enums/move-type.enum';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class MovementSocketService {
  constructor(private socketClientService: SocketClientService) {}

  sendMoveRequest(roomId: string, newPosition: Vec2, moveType: MoveType) {
    this.socketClientService.send(MovementEvents.PlayerMoved, { roomId, newPosition, moveType });
  }

  sendMoveIntent(roomId: string, direction: Vec2) {
    this.socketClientService.send(MovementEvents.MoveIntent, { roomId, direction });
  }

  requestMovementState(roomId: string) {
    this.socketClientService.send(MovementEvents.GetMovementState, roomId);
  }

  onMovementState() {
    return this.socketClientService.onObservable<{
      roomId?: string;
      playerId: string;
      movesRemaining: number;
      baseMovesRemaining?: number;
      bonusMovesRemaining?: number;
      accessiblePositions?: Vec2[];
      board?: GameBoard;
    }>(MovementEvents.MovementState);
  }

  onMovementRejected() {
    return this.socketClientService.onObservable<{ message: string }>(MovementEvents.MovementRejected);
  }

  onMovePlayer() {
    return this.socketClientService.onObservable<{
      roomId?: string;
      board: GameBoard;
      newPosition: Vec2;
      moveType: MoveType;
    }>(MovementEvents.CurrPlayerMoved);
  }

  onTakeFlag() {
    return this.socketClientService.onObservable<Player>(MovementEvents.TakeFlag);
  }


}
