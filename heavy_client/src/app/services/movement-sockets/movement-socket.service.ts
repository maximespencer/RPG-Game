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

  onMovePlayer() {
    return this.socketClientService.onObservable<{ board: GameBoard, newPosition: Vec2, moveType: MoveType }>(MovementEvents.CurrPlayerMoved);
  }

  onTakeFlag() {
    return this.socketClientService.onObservable<Player>(MovementEvents.TakeFlag);
  }


}
