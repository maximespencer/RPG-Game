import { Injectable } from '@angular/core';
import { isTileEmpty } from '@app/classes-and-functions/tile-helper-function/tile-items-empty';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { MoveType } from '@common/enums/move-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({ providedIn: 'root' })
export class PlayerMovesService {
  private authoritativePositions: Vec2[] = [];

  constructor(
    private movementSocketService: MovementSocketService,
    private tileService: TileService,
  ) {}

  requestMove(roomId: string, direction: Vec2): void {
    this.movementSocketService.sendMoveIntent(roomId, direction);
  }

  setAccessiblePositions(positions: Vec2[]): void {
    this.authoritativePositions = positions;
  }

  getAuthoritativeAccessibleTiles(board: GameBoard): GameTile[] {
    const keys = new Set(this.authoritativePositions.map(position => `${position.x},${position.y}`));
    return board.tiles.filter(tile => keys.has(`${tile.position.x},${tile.position.y}`));
  }

  handleJump(roomId: string, tileId: string, board: GameBoard): void {
    const [, xString, yString] = tileId.split('-');
    const newPosition = { x: +xString, y: +yString };
    const tile = this.tileService.getTileFromPosition(newPosition, board.tiles);
    if (!tile || !this.isValidJumpDestination(tile) || !isTileEmpty(tile)) return;
    this.movementSocketService.sendMoveRequest(roomId, newPosition, MoveType.DebugJump);
  }

  private isValidJumpDestination(tile: GameTile): boolean {
    return !tile.player && tile.type !== TileType.ClosedDoor &&
      tile.type !== TileType.Wall && !this.tileService.hasSanctuary(tile);
  }
}
