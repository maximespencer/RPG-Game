import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Injectable, signal } from '@angular/core';
import { getTileFromPosition } from '@app/classes-and-functions/tile-helper-function/find-tile-position';
import { TELEPORTATION_TILE_LIMIT } from '@app/consts/advanced-editor.consts';
import { EditorService } from '@app/services/editor-service/editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { v4 as uuidv4 } from 'uuid';

@Injectable({
  providedIn: 'root'
})
export class AdvancedEditorService {
  private sanctuaryRemove = signal<Tile | null>(null);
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
    this.teleportationPairCounter++;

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
    const prevTile = tile.teleportationData?.overWrittenTile;
    if (!prevTile) return;
    tile.type = prevTile.type;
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
    if (this.leftClickCounter === 1 && tile.teleportationData) {
      this.restorePreviousType(tile);
      this.leftClickCounter = 0;
      return;
    }

    const sharedId = tile.teleportationData?.sharedId;
    if (sharedId) {
      this.removeTeleportationPair(this.editorService.board, sharedId);
    }
  }

  /** Expose a setter for components to trigger removal */
  private emitSanctuaryRemove(tile: Tile): void {
    this.sanctuaryRemove.set(tile);
  }

  /** Expose the signal so components can react */
  get sanctuaryRemoveSignal() {
    return this.sanctuaryRemove.asReadonly();
  }

  /** Increase tile only once */
  removeSanctuary(tile: Tile, tiles: Tile[]): void {
    if (!tile.item || !this.isSanctuary(tile.item)) return;
    const sanctuaryType = tile.item.type;
    const neighborOffsets = [-1, 0, 1];

    const positions: Vec2[] = neighborOffsets.flatMap(dx =>
      neighborOffsets.map(dy => ({ x: tile.position.x + dx, y: tile.position.y + dy }))
    );

    const sanctuaryTiles = positions
      .map(pos => getTileFromPosition(pos, tiles))
      .filter((foundTile): foundTile is Tile => !!foundTile && foundTile.item?.type === sanctuaryType);

    if (sanctuaryTiles.length) {
      sanctuaryTiles.forEach(foundTile => (foundTile.item = null));
      this.objectItemService.increaseObjectCount(sanctuaryType);
    }

  }
  /**
 * Determines which 2×2 tile positions form a valid sanctuary placement
 * that includes the player's drop tile and stays within board limits.
 *
 * Tries several offset patterns (unflipped or flipped) so that
 * the sanctuary can "fit" around the anchor tile even if the player
 * dropped it near an edge or corner.
 *
 * @returns An array of 4 Vec2 positions if valid, otherwise null.
 */
  private getSanctuaryTilesPosition(
    draggedTile: Tile,
    boardSize: BoardSize
  ): Vec2[] {
    const anchor = draggedTile.position;
    const baseOffsets: Vec2[] = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ];

    const variants = this.generateFlippedOffsets(baseOffsets);

    for (const offsets of variants) {
      for (const offset of offsets) {
        const offsetAnchor = { x: anchor.x - offset.x, y: anchor.y - offset.y };

        const positions = offsets.map((offset_) => ({
          x: offsetAnchor.x + offset_.x,
          y: offsetAnchor.y + offset_.y
        }));

        const allInside = positions.every(
          (position) =>
            position.x >= 0 &&
            position.y >= 0 &&
            position.x < boardSize &&
            position.y < boardSize
        );

        if (allInside) {
          return positions;
        }
      }
    }

    return [];
  }

  /** Generates flipped and mirrored variants of a 2×2 offset pattern. */
  private generateFlippedOffsets(baseOffsets: Vec2[]): Vec2[][] {
    return [
      baseOffsets, // original
      baseOffsets.map((offset) => ({ x: -offset.x, y: offset.y })), // horizontal flip
      baseOffsets.map((offset) => ({ x: offset.x, y: -offset.y })), // vertical flip
      baseOffsets.map((offset) => ({ x: -offset.x, y: -offset.y })) // both flips
    ];
  }

  /** Attempts to place a sanctuary */
  private placeSanctuary(
    objectItem: ObjectItem,
    draggedTile: Tile,
    boardSize: BoardSize,
    board: Tile[]
  ): void {
    // Compute the 2×2 sanctuary positions that include the dragged tile,
    // adjusted to stay inside board boundaries.
    const positions = this.getSanctuaryTilesPosition(draggedTile, boardSize);

    if (!positions) {
      return;
    }


    // Final validation: make sure all selected tiles are available
    const allAvailable = this.isSanctuaryDropPossible(positions, board);
    if (!allAvailable) return;

    // Place the sanctuary tiles
    const sanctuaryId = uuidv4();
    positions.forEach((position, index) => {
      const tile = getTileFromPosition(position, board);
      if (tile) {
        this.addSanctuaryTile(tile, objectItem, index, sanctuaryId);
      }

    });
  }

  /** Adds sanctuary to a single tile without decreasing count 4 times */
  private addSanctuaryTile(
    tile: Tile,
    objectItem: ObjectItem,
    count: number,
    sanctuaryId: string
  ): void {
    count++;
    const nSanctuaryTiles = 4;
    const blockedTypes = [TileType.Wall, TileType.ClosedDoor, TileType.OpenedDoor];
    const isAllowedItemDrop = blockedTypes.includes(tile.type);
    if (isAllowedItemDrop) return;

    if (!tile.item) {
      tile.item = {
        ...objectItem,
        imagePathSanctuary: `${this.objectItemService
          .getObjectImage(objectItem.type)
          .replace('.png', '')}${count}.png`,
        sanctuaryId,
      };
    }

    if (count === nSanctuaryTiles) {
      this.objectItemService.decreaseObjectCount(objectItem.type);
    }
  }

  /** Called when the user changes tool before completing teleportation */
  handleToolChange(board: Board): void {
    this.cancelFirstTeleportation(board);
  }

  /** Checks if all 2x2 tiles are available for sanctuary placement */
  private isSanctuaryDropPossible(tilesPositions: Vec2[], board: Tile[]): boolean {
    return tilesPositions.every((pos) => {
      const tile = getTileFromPosition(pos, board);
      return tile && this.isTileAvailable(tile);
    });
  }

  private isTileAvailable(tile: Tile): boolean {
    const blockedTypes = [TileType.Wall, TileType.ClosedDoor, TileType.OpenedDoor, TileType.Teleportation];
    return tile.item == null && !blockedTypes.includes(tile.type);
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
      if (tile.item && this.isSanctuary(tile.item)) {
        this.emitSanctuaryRemove(tile);
      } else if (tile.item) {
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

  handleObjectDropFromTile(
    event: CdkDragDrop<Tile>,
    tile: Tile,
    size: BoardSize,
    board: Tile[]
  ): void {
    const objectItem = event.item.data.item;
    const sourceTile = event.item.data;
    if (this.isSanctuary(objectItem)) {
      this.handleSanctuaryDropFromTile(objectItem, tile, sourceTile, size, board);
      return;
    } else if (objectItem.type === ObjectType.Shuttle && !this.isAllowedShuttleDrop(tile)) {
      return; //dont drop a shuttle if unallowed
    }
    this.removeTileItem(sourceTile);
    this.addTileItem(tile, objectItem);
  }
  private isAllowedShuttleDrop(tile: Tile) {
    return tile.type === TileType.Sky;
  }
  handleObjectDropFromToolbox(event: CdkDragDrop<ObjectItem>, tile: Tile, size: BoardSize, board: Tile[]): void {
    const objectItem = event.item.data;

    if (this.isSanctuary(objectItem)) {
      this.placeSanctuary(objectItem, tile, size, board);
    } else if (objectItem.type === ObjectType.Shuttle && !this.isAllowedShuttleDrop(tile)) {
      return; //dont drop a shuttle if unallowed
    }
    else {
      this.addTileItem(tile, objectItem);
    }
  }

  private handleSanctuaryDropFromTile(
    objectItem: ObjectItem,
    draggedTile: Tile,
    sourceTile: Tile,
    size: BoardSize,
    board: Tile[]
  ): void {
    this.removeSanctuary(sourceTile, board);
    this.placeSanctuary(objectItem, draggedTile, size, board);
  }

  /** Checks if object is Sanctuary */
  isSanctuary(objectItem: ObjectItem | null): boolean {
    if (!objectItem) return false;
    return (
      objectItem.type === ObjectType.FightSanctuary ||
      objectItem.type === ObjectType.HealingSanctuary
    );
  }

  /** Checks if the tile is a door */
  private isTileADoor(tile: Tile): boolean {
    return (
      tile.type === TileType.ClosedDoor || tile.type === TileType.OpenedDoor
    );
  }

  /**
   * @param tileSanctuary on of the 4 sanctuary tiles 
   * @param board the Tile[] we are searching in
   * @returns the 4 sanctuary tiles including the one we used to search
   */
  findSanctuaryTilesWithId(tileSanctuary: Tile, board: Tile[]) {
    if (!tileSanctuary.item) return [];
    if (this.isSanctuary(tileSanctuary.item)) {
      const sanctuaryId = tileSanctuary.item.sanctuaryId;
      if (!sanctuaryId) return [];

      return board.filter(tile => tile.item?.sanctuaryId === sanctuaryId);

    } return [];
  }

  resetTeleportationPairCounter(): void {
    this.teleportationPairCounter = 0;
  }

}