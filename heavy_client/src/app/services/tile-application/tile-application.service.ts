import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { Injectable } from '@angular/core';
import { TileApplicationType } from '@app/enums/tile-application-types.enum';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { BehaviorSubject } from 'rxjs';

/**
 * Handles all tile application and removal service during edition of a board
 */
@Injectable({
  providedIn: 'root'
})
export class TileApplicationService {

  // Stores active tile
  private selectedTileTypeSubject = new BehaviorSubject<TileType | null>(null);
  selectedTileType$ = this.selectedTileTypeSubject.asObservable();

  private visitedTiles = new Set<string>();

  constructor(
    private advancedEditorService: AdvancedEditorService,
    private editorService: EditorService,
  ) {}

  /**
   * Getter for visitedTiles
   */
  getVisitedTiles(): Set<string> {
    return this.visitedTiles;
  }

  /**
   * Adds a position to visited tiles
   */
  addVisitedTile(position: Vec2): void {
    this.visitedTiles.add(`${position.x},${position.y}`);
  }

  /**
   * Checks if a position has been visited
   */
  hasTileVisited(position: Vec2): boolean {
    return this.visitedTiles.has(`${position.x},${position.y}`);
  }

  /**
   * Clears the visited tiles
   */
  clearVisitedTiles(): void {
    this.visitedTiles.clear();
  }

  /**
   * Sets selectedTileType as the active tile
   */
  setActiveTile(tileType: TileType | null): void {
    if (tileType !== TileType.Teleportation) {
      this.advancedEditorService.handleToolChange(this.editorService.board);
    }

    this.selectedTileTypeSubject.next(tileType);
  }

  /**
  * Replace old tile with new
  */
  replaceTile(tile: Tile, tiles: Tile[], applicationType: TileApplicationType): void {
    const currSelectedTile = this.selectedTileTypeSubject.value;
    const isPaintApplyTeleportation = applicationType === TileApplicationType.Paint && currSelectedTile === TileType.Teleportation;
    if (!currSelectedTile || isPaintApplyTeleportation) {
      return;
    }

    if (currSelectedTile === TileType.Teleportation && currSelectedTile !== tile.type) {
      if (this.advancedEditorService.isSanctuary(tile.item)) return;
      this.advancedEditorService.handleTeleportationPlacement(tile);
    }

    const isSelectedDoor = currSelectedTile === TileType.ClosedDoor;
    const isTileClosedDoor = tile.type === TileType.ClosedDoor;

    if (isSelectedDoor && isTileClosedDoor) {
      this.openDoor(tile);
      return;
    } else {
      if (currSelectedTile === TileType.ClosedDoor || currSelectedTile === TileType.Wall) {
        if (this.advancedEditorService.isSanctuary(tile.item)) {
          this.advancedEditorService.removeSanctuary(tile, tiles);
        } else if (tile.item) {
          this.advancedEditorService.removeTileItem(tile);
        }

      }
      tile.type = currSelectedTile as TileType;
    }

    if (this.advancedEditorService.isTeleportationPairLimitReached(currSelectedTile)) {
      this.setActiveTile(null);
    }
  }

  /**
   * Remove a tile
   */
  removeTile(tile: Tile): void {
    if (tile.type === TileType.Teleportation && tile.teleportationData) {
      this.advancedEditorService.handleTeleportationRemoval(tile);
    } else {
      tile.type = TileType.Moon;
    }
  }


  /**
   * decides whether to supress tile, item or sanctuary
   */
  handleRightClickOnTile(tile: Tile, tiles: Tile[]): void {
    if (!tile) return;

    if (this.advancedEditorService.isSanctuary(tile.item)) {
      this.advancedEditorService.removeSanctuary(tile, tiles);
    } else if (tile.item) {
      this.advancedEditorService.removeTileItem(tile);
    } else {
      this.removeTile(tile);
    }
  }

  /**
   * Open door
   */
  private openDoor(tile: Tile): void {
    tile.type = TileType.OpenedDoor;
  }


  onObjectDropOnBoard(event: CdkDragDrop<ObjectItem | Tile>, tile: Tile, size: BoardSize, board: Tile[]): void {
    if (!event.isPointerOverContainer) {
      return;
    }

    if (event.previousContainer.id !== 'object-palette-list') {
      this.advancedEditorService.handleObjectDropFromTile(event as CdkDragDrop<Tile>, tile, size, board);
    } else if (event.container.id.startsWith('tile-')) {
      this.advancedEditorService.handleObjectDropFromToolbox(event as CdkDragDrop<ObjectItem>, tile, size, board);
    }
  }
  /**
  * Estimates what tiles should be included in tile action
  * CREDIT : This is inspired by Bresenham's algorithm and heavily
  * inspired by Gemini 2.5 Flash AI
  */
  estimateTilePath(start: Vec2, end: Vec2): Vec2[] {
    const path: Vec2[] = [];
    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);
    const stepx = (start.x < end.x) ? 1 : -1;
    const stepy = (start.y < end.y) ? 1 : -1;
    let err = dx - dy; // error term : tracks deviation of idealized line from actual grid points

    let x = start.x;
    let y = start.y;

    while (true) {
      path.push({ x, y });
      if (x === end.x && y === end.y) break;
      const e2 = 2 * err; // double error term : quick way to check current err without a division
      if (e2 > -dy) {
        err -= dy;
        x += stepx;
      }
      if (e2 < dx) {
        err += dx;
        y += stepy;
      }
    }
    return path;
  }
}

