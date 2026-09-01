import { Injectable } from '@angular/core';
import { isTileEmpty } from '@app/classes-and-functions/tile-helper-function/tile-items-empty';
import { hasItem } from '@app/classes-and-functions/tile-helper-function/tile-items-type';
import { TILE_COST_RIDE, TILES_COST } from '@app/consts/tile-cost-consts';
import { DfsContext } from '@app/interfaces/dfs-context';
import { PlayerMoveContext } from '@app/interfaces/player-move-context';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class PlayerMovesService {

  constructor(
    private movementSocketService: MovementSocketService,
    private tileService: TileService,
  ) {}

  /** 
   * Handles a move request from the user
   */
  handlePlayerMove(context: PlayerMoveContext): void {
    const { currPosition, direction, accessibleTiles, roomId, tiles, moveType } = context;

    const newTilePosition = this.tileService.getTranslatedPosition(currPosition, direction);
    const tile = this.tileService.getTileFromPosition(newTilePosition, tiles);

    if (!tile || !this.isTileAccessible(accessibleTiles, newTilePosition)) return;

    if (this.handleTeleport(tile, tiles, roomId)) return;

    this.sendMove(tile, roomId, newTilePosition, moveType);
  }

  private handleTeleport(tile: GameTile, tiles: GameTile[], roomId: string): boolean {
    if (tile.type !== TileType.Teleportation) return false;

    const linkedPosition = this.tileService.findLinkedTilePosition(tile, tiles);
    if (!linkedPosition) return false;

    const linkedTile = this.tileService.getTileFromPosition(linkedPosition, tiles);
    const canTeleport = linkedTile && !this.tileService.isTileOccupied(linkedTile) && this.isTileMoveValid(linkedTile);

    if (!canTeleport) return false;

    this.movementSocketService.sendMoveRequest(roomId, linkedPosition, MoveType.Teleportation);
    return true;
  }

  private sendMove(tile: GameTile, roomId: string, position: Vec2, moveType: MoveType): void {
    const typeToSend = moveType === MoveType.Riding ? MoveType.Riding : MoveType.ArrowMove;
    this.movementSocketService.sendMoveRequest(roomId, position, typeToSend);
  }


  /**
     * handles player jump in debug mode
     */
  handleJump(roomId: string, tileId: string, board: GameBoard) {
    const [, xStr, yStr] = tileId.split('-');
    const newTilePosition = { x: +xStr, y: +yStr };
    const tile = this.tileService.getTileFromPosition(newTilePosition, board.tiles);
    if (!tile || !this.isTileMoveValid(tile) || !isTileEmpty(tile)) return;
    this.movementSocketService.sendMoveRequest(roomId, newTilePosition, MoveType.DebugJump);
  }

  /**
 * Finds all possibly accessible tiles with moves left
 */
  findAllAccessibleTiles(nMoves: number, board: GameBoard, startPosition: Vec2, moveType?: MoveType): GameTile[] {
    if (nMoves < 0) return [];

    const accessibleTiles: GameTile[] = [];
    const visitedTiles = new Map<string, number>(); // coordinates + cost

    const startTile = this.tileService.getTileFromPosition(startPosition, board.tiles);
    if (startTile) {
      const context = {
        tile: startTile,
        nMoves,
        board,
        visitedTiles,
        accessibleTiles,
        moveType
      };
      this.dfsTiles(context);
    }

    const neighbors = this.tileService.findNeighboringTiles(startPosition, board);

    for (const neighbor of neighbors) {
      if (neighbor.type !== TileType.Teleportation) continue;

      const linkedPos = this.tileService.findLinkedTilePosition(neighbor, board.tiles);
      if (!linkedPos) continue;

      const linkedTile = this.tileService.getTileFromPosition(linkedPos, board.tiles);
      if (!linkedTile) continue;

      const costTable = moveType === MoveType.Riding ? TILE_COST_RIDE : TILES_COST;
      const enterCost = costTable[neighbor.type];
      const newMovesAfterEntering = nMoves - enterCost;
      if (newMovesAfterEntering < 0) continue;

      const secondaryVisited = new Map<string, number>();
      const secondaryContext = {
        tile: linkedTile,
        nMoves: newMovesAfterEntering,
        board,
        visitedTiles: secondaryVisited,
        accessibleTiles,
        moveType
      };

      this.dfsTiles(secondaryContext);
    }
    return accessibleTiles.filter(tile => !(tile.position.x === startPosition.x && tile.position.y === startPosition.y));
  }

  /**
   * Checks if a tile is within the accessible tiles 
   */
  isTileAccessible(accessibleTiles: GameTile[], tilePosition: Vec2): boolean {
    const tile = this.tileService.getTileFromPosition(tilePosition, accessibleTiles);
    return !!tile;
  }

  /**
   * Calculates the new moveCount depending on tile type
   */
  getMoveCountAfterMove(
    currMoveCount: number,
    tilePosition: Vec2,
    board: GameTile[],
    moveType: MoveType
  ): number {
    const tile = this.tileService.getTileFromPosition(tilePosition, board);
    if (!tile) return -Infinity;

    const costTable =
      moveType === MoveType.Riding ? TILE_COST_RIDE : TILES_COST;

    return currMoveCount - costTable[tile.type];
  }

  /**
   * Checks if tile is a valid tile to move onto, 
   * no player, not closed door, not a wall
   */
  private isTileMoveValid(tile: GameTile): boolean {
    return !(
      tile.player ||
      tile.type === TileType.ClosedDoor ||
      tile.type === TileType.Wall ||
      (this.tileService.hasSanctuary(tile))
    );
  }

  private dfsTiles(context: DfsContext): void {
    const { tile,
      nMoves,
      board,
      visitedTiles,
      accessibleTiles,
      moveType } = context;

    const key = `${tile.position.x},${tile.position.y}`;
    const visitedTileCost = visitedTiles.get(key);

    if (visitedTileCost && visitedTileCost >= nMoves) return;

    visitedTiles.set(key, nMoves);

    if (!accessibleTiles.includes(tile)) {
      accessibleTiles.push(tile);
    }


    const neighbors = this.tileService.findNeighboringTiles(tile.position, board);

    const costTable = moveType === MoveType.Riding ? TILE_COST_RIDE : TILES_COST;

    for (const neighbor of neighbors) {

      if (neighbor.type === TileType.Teleportation) {
        if (!accessibleTiles.includes(neighbor)) {
          accessibleTiles.push(neighbor);
        }
        continue;
      }
      const cost = costTable[neighbor.type];
      const newMovesCount = nMoves - cost;

      const canStep =
        moveType === MoveType.Riding
          ? this.isTileMoveValid(neighbor)   // riding → ignore item checks
          : this.canStepOnTile(neighbor, moveType);  // normal → check for spaceShips


      if (newMovesCount >= 0 && canStep) {
        const neighborKey = `${neighbor.position.x},${neighbor.position.y}`;
        const previousVisit = visitedTiles.get(neighborKey);
        if (previousVisit !== undefined && previousVisit >= newMovesCount) continue;
        const context2 = {
          tile: neighbor,
          nMoves: newMovesCount,
          board,
          visitedTiles,
          accessibleTiles,
          moveType
        };
        this.dfsTiles(context2);
      }
    }
  }


  private canStepOnTile(tile: GameTile, moveType?: MoveType): boolean {
    if (hasItem(ObjectType.Shuttle, tile) && moveType !== MoveType.BoardedSpaceship) return false;
    if (!this.isTileMoveValid(tile)) return false;

    return true;
  }
}
