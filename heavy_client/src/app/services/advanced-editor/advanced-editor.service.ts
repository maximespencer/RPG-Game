import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Injectable } from '@angular/core';
import { TELEPORTATION_TILE_LIMIT } from '@app/consts/advanced-editor.consts';
import { EditorService } from '@app/services/editor-service/editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { v4 as uuidv4 } from 'uuid';

@Injectable({
  providedIn: 'root'
})
export class AdvancedEditorService {
  private leftClickCounter = 0;
  private lastTeleportationId!: string;
  private teleportationPairIndexMap = new Map<string, number>();
  private teleportationPairCounter = 0;

  constructor(
    private editorService: EditorService,
    private objectItemService: ObjectItemService
  ) {}

  /** Checks if the maximum teleportation pair limit has not been reached. */
  isWithinTeleportationPairLimit(board: Board): boolean {
    return (
      board.tiles.filter((tile) => tile.type === TileType.Teleportation).length <
      TELEPORTATION_TILE_LIMIT
    );
  }

  /** Initializes the first teleportation tile data */
  private initializeTeleportationData(tile: Tile): void {
    const sharedId = uuidv4();
    const usedIndices = new Set(
      this.editorService.board.tiles
        .filter((boardTile) => boardTile.type === TileType.Teleportation)
        .map((boardTile) => boardTile.teleportationData?.pairIndex),
    );
    // Pair count is not an index: removing pair 1 can leave pairs 2 and 3.
    // Read the live board so loaded maps and cancelled placements work too.
    this.teleportationPairCounter = 1;
    while (usedIndices.has(this.teleportationPairCounter)) this.teleportationPairCounter++;

    tile.teleportationData = {
      sharedId,
      pairIndex: this.teleportationPairCounter,
      overWrittenTile: structuredClone(tile)
    };

    this.lastTeleportationId = sharedId;
    this.teleportationPairIndexMap.set(sharedId, this.teleportationPairCounter);
  }

  /** Links the second teleportation tile to the same sharedId as the first one. */
  private boundTile(tile: Tile): void {
    const index = this.teleportationPairIndexMap.get(this.lastTeleportationId);

    if (!index) return;

    tile.teleportationData = {
      sharedId: this.lastTeleportationId,
      pairIndex: index,
      overWrittenTile: structuredClone(tile)
    };
  }

  /** Handles teleportation placement */
  handleTeleportationPlacement(tile: Tile): void {
    this.leftClickCounter++;

    if (this.leftClickCounter > 1) {
      this.boundTile(tile);
      this.leftClickCounter = 0;
      return;
    }

    this.initializeTeleportationData(tile);
    if (!tile.teleportationData) return;
    this.lastTeleportationId = tile.teleportationData.sharedId;

  }

  /** Cancels placement of the first teleportation tile. */
  cancelFirstTeleportation(board: Board): void {
    if (this.leftClickCounter === 1 && this.lastTeleportationId) {
      const firstTile = board.tiles.find(
        (tile) => tile.teleportationData?.sharedId === this.lastTeleportationId
      );

      if (firstTile) {
        this.restorePreviousType(firstTile);
      }

      this.leftClickCounter = 0;
    }
  }

  /** Removes both teleportation tiles sharing the same ID and resets them to Sky. */
  private removeTeleportationPair(board: Board, sharedId: string): void {
    const linkedTiles = board.tiles.filter(
      (tile) => tile.teleportationData?.sharedId === sharedId
    );

    for (const tile of linkedTiles) {
      tile.type = TileType.Moon;
      tile.teleportationData = undefined;
    }

    this.teleportationPairIndexMap.delete(sharedId);
    this.teleportationPairCounter = this.teleportationPairIndexMap.size;
  }

  /** Restores the original tile type of a canceled first teleportation tile. */
  private restorePreviousType(tile: Tile): void {
    const teleportationData = tile.teleportationData;
    const prevTile = teleportationData?.overWrittenTile;
    if (!teleportationData || !prevTile) return;
    this.teleportationPairIndexMap.delete(teleportationData.sharedId);
    tile.type = prevTile.type;
    tile.teleportationData = undefined;
  }

  /** Checks if teleportation pair limit is reached. */
  isTeleportationPairLimitReached(currTileType: TileType): boolean {
    return (
      currTileType === TileType.Teleportation &&
      !this.isWithinTeleportationPairLimit(this.editorService.board)
    );
  }

  /** Handles teleportation removal logic. */
  handleTeleportationRemoval(tile: Tile): void {
    if (this.leftClickCounter === 1 && tile.teleportationData?.sharedId === this.lastTeleportationId) {
      this.restorePreviousType(tile);
      this.leftClickCounter = 0;
      return;
    }

    const sharedId = tile.teleportationData?.sharedId;
    if (sharedId) {
      this.removeTeleportationPair(this.editorService.board, sharedId);
    }
  }

  /** Called when the user changes tool before completing teleportation */
  handleToolChange(board: Board): void {
    this.cancelFirstTeleportation(board);
  }

  /** Removes object from tile */
  removeTileItem(tile: Tile): void {
    if (tile.item) {
      this.objectItemService.increaseObjectCount(tile.item.type);
    }
    tile.item = null;
  }

  handleDropBackInToolbox(event: CdkDragDrop<ObjectItem[]>): void {
    if (event.previousContainer.id.startsWith('tile-')) {
      const tile: Tile = event.item.data;
      if (tile.item) {
        this.removeTileItem(tile);
      }
    }
  }

  /** Adds object to tile */
  addTileItem(tile: Tile, objectItem: ObjectItem): void {
    const isAllowedItemDrop =
      tile.type === TileType.Wall || this.isTileADoor(tile);
    if (isAllowedItemDrop) return;

    if (!tile.item) {
      tile.item = objectItem;
      this.objectItemService.decreaseObjectCount(objectItem.type);
    }
  }

  handleObjectDropFromTile(event: CdkDragDrop<Tile>, tile: Tile): void {
    const objectItem = event.item.data.item;
    const sourceTile = event.item.data;
    if (objectItem.type === ObjectType.Shuttle && !this.isAllowedShuttleDrop(tile)) {
      return; //dont drop a shuttle if unallowed
    }
    this.removeTileItem(sourceTile);
    this.addTileItem(tile, objectItem);
  }
  private isAllowedShuttleDrop(tile: Tile) {
    return tile.type === TileType.Sky;
  }
  handleObjectDropFromToolbox(event: CdkDragDrop<ObjectItem>, tile: Tile): void {
    const objectItem = event.item.data;

    if (objectItem.type === ObjectType.Shuttle && !this.isAllowedShuttleDrop(tile)) {
      return; //dont drop a shuttle if unallowed
    }
    else {
      this.addTileItem(tile, objectItem);
    }
  }

  /** Checks if the tile is a door */
  private isTileADoor(tile: Tile): boolean {
    return (
      tile.type === TileType.ClosedDoor || tile.type === TileType.OpenedDoor
    );
  }

  resetTeleportationPairCounter(): void {
    this.teleportationPairCounter = 0;
    this.teleportationPairIndexMap.clear();
    this.leftClickCounter = 0;
    this.lastTeleportationId = '';
  }

}
