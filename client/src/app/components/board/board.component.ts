import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, effect, HostListener, OnDestroy, OnInit } from '@angular/core';
import { MatGridListModule } from '@angular/material/grid-list';
import { getTileFromPosition } from '@app/classes-and-functions/tile-helper-function/find-tile-position';
import { TileComponent } from '@app/components/tile/tile.component';
import { ClickState } from '@app/enums/click-state.enum';
import { TileApplicationType } from '@app/enums/tile-application-types.enum';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { Board } from '@common/interfaces/board.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Subscription } from 'rxjs';
@Component({
  selector: 'app-board',
  standalone: true,
  imports: [
    MatGridListModule,
    TileComponent,
    DragDropModule,
  ],
  templateUrl: './board.component.html',
  styleUrl: './board.component.scss'
})
/**
 * Implements the board rendered in edition page. 
 * Handles mouse and drag-drop event on board
 */
export class BoardComponent implements OnInit, OnDestroy {

  protected size: BoardSize = BoardSize.Small;
  protected board: Board = { tiles: [] };
  private boardSub: Subscription;
  protected draggedSanctuaryTiles: Set<Vec2> = new Set();

  private isLeftClick: boolean = false;
  private isRightClick: boolean = false;
  private lastTilePosition: Vec2 | null = null;

  constructor(
    private tileApplicationService: TileApplicationService,
    private editorService: EditorService,
    private advancedEditorService: AdvancedEditorService
  ) {
    this.listenToSanctuaryChanges();
  }

  ngOnInit() {
    this.size = this.editorService.getBoardSize();
    this.boardSub = this.editorService.updatedBoard$.subscribe(board => {
      this.board = board;
      this.advancedEditorService.resetTeleportationPairCounter();
    });
  }

  ngOnDestroy() {
    this.boardSub.unsubscribe();
  }
  listenToSanctuaryChanges() {
    effect(
      () => {
        const tile = this.advancedEditorService.sanctuaryRemoveSignal();
        if (tile) {
          this.advancedEditorService.removeSanctuary(
            tile,
            this.board.tiles);
        }
      });
  }
  /**
   * Handles tile mousedown event
   */
  protected onTileMouseDown(event: MouseEvent, tile: Tile): void {
    this.lastTilePosition = tile.position;

    if (event.button === ClickState.Left && !tile.item) {
      this.isLeftClick = true;
      if (this.tileApplicationService.hasTileVisited(tile.position)) {
        return;
      }
      this.tileApplicationService.replaceTile(tile, this.board.tiles, TileApplicationType.Click);
    } else if (event.button === ClickState.Right) {
      this.isRightClick = true;
      this.tileApplicationService.handleRightClickOnTile(tile, this.board.tiles);
    }
    this.tileApplicationService.addVisitedTile(tile.position);
  }

  /**
   * 
   * Handles board mouseenter event for tile actions
   */
  protected onBoardMouseEnter(tile: Tile): void {
    const isClicking = this.isLeftClick || this.isRightClick;
    if (isClicking && this.lastTilePosition) {
      const tilePath = this.tileApplicationService.estimateTilePath(this.lastTilePosition, tile.position);
      this.handleTileAction(tilePath);
    }
    this.lastTilePosition = tile.position;
  }

  /**
   * Handles mouseup event to deactivate tile activities
   */
  @HostListener('window:mouseup')
  protected onMouseUp(): void {
    this.isLeftClick = false;
    this.isRightClick = false;
    this.lastTilePosition = null;
    this.tileApplicationService.clearVisitedTiles();
  }

  protected onObjectDrop(event: CdkDragDrop<ObjectItem | Tile>, tile: Tile): void {
    this.tileApplicationService.onObjectDropOnBoard(event, tile, this.size, this.board.tiles);
  }

  protected trackTileId(tile: Tile): string {
    return `${tile.position.x}-${tile.position.y}`;
  }

  /**
   * Handles tiles action from tile path
   */
  private handleTileAction(path: Vec2[]): void {
    for (const position of path) {
      const tile = getTileFromPosition(position, this.board.tiles);

      if (!tile || this.tileApplicationService.hasTileVisited(position)) {
        continue;
      }

      if (this.isLeftClick) {
        this.tileApplicationService.replaceTile(tile, this.board.tiles, TileApplicationType.Paint);
      } else if (this.isRightClick) {
        this.tileApplicationService.removeTile(tile);
      }
      this.tileApplicationService.addVisitedTile(position);
    }
  }

  /**
   * Cancels teleportation placement when Escape is pressed.
   */
  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    this.advancedEditorService.cancelFirstTeleportation(this.board);
  }
  protected onDragStart(tile: Tile) {
    const sanctuaryTiles = this.advancedEditorService.findSanctuaryTilesWithId(tile, this.board.tiles);
    this.draggedSanctuaryTiles = new Set(sanctuaryTiles.map(tileSanctuary => tileSanctuary.position));

  }

  protected onDragEnd() {
    this.draggedSanctuaryTiles.clear();
  }
  protected hideItem(tile: Tile): boolean {
    return this.draggedSanctuaryTiles.has(tile.position);
  }
}
