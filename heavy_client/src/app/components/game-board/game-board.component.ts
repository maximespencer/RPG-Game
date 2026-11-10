import { NgClass } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { MatGridListModule } from '@angular/material/grid-list';
import { GameTileComponent } from '@app/components/game-tile/game-tile.component';
import { ArrowKeyState } from '@app/enums/arrow-key-state.enum';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-game-board',
  imports: [GameTileComponent, MatGridListModule, NgClass],
  templateUrl: './game-board.component.html',
  styleUrl: './game-board.component.scss'
})
export class GameBoardComponent implements OnInit, OnDestroy {

  private keyReleased: ArrowKeyState | null = null;

  protected boardSize: BoardSize;
  protected board: GameBoard = { tiles: [] };
  protected accessibleTiles: GameTile[] = [];

  private subscriptions: Subscription = new Subscription();

  constructor(
    private readonly gameCoordinator: GameCoordinatorService,
  ) {}

  ngOnInit() {
    this.setupSubscriptions();
    this.boardSize = this.gameCoordinator.boardSize;
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
  }

  private get isKeyReleased(): boolean {
    return !!this.keyReleased;
  }

  // The arrows move our player: they must not also scroll the page (or a list under the pointer).
  // A text field (the chat) keeps them for its caret.
  @HostListener('window:keydown', ['$event'])
  preventArrowScroll(event: KeyboardEvent): void {
    if (!event.code.startsWith('Arrow')) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) return;
    event.preventDefault();
  }

  @HostListener('window:keyup', ['$event'])
  handleArrowKeyRelease(event: KeyboardEvent): void {
    // Typing in any field (chat, channel name...) must not move the player or toggle debug mode.
    if (this.isTypingTarget(event.target)) return;
    const key = event.code.toLowerCase();
    if (event.code === 'KeyD' && this.gameCoordinator.isOrganizer) {
      this.gameCoordinator.toggleDebugMode();
      return;
    }

    if (!key.startsWith('arrow') || this.isKeyReleased || !this.gameCoordinator.isMyTurn) return;

    const direction = this.findKeyDirection(key);
    if (direction) {
      this.gameCoordinator.handleMove(direction, this.accessibleTiles);
    }


    this.keyReleased = null;
  }

  @HostListener('contextmenu', ['$event'])
  onRightClick(event: MouseEvent) {
    event.preventDefault();

    const target = event.target as HTMLElement;
    const id = target.closest('mat-grid-tile')?.id;
    if (!id) return;
    this.gameCoordinator.handleDebugJump(id);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
  }

  protected trackTileId(tile: GameTile): string {
    return `${tile.position.x}-${tile.position.y}`;
  }

  /**
   * Checks if a tile is accessible
   */
  protected isTileActionable(tile: GameTile): boolean {
    return this.gameCoordinator.isTileActionable(tile);
  }

  protected isTileAccessible(tile: GameTile): boolean {
    return this.gameCoordinator.isTileAccessible(tile, this.accessibleTiles);
  }

  /**
   * Sets keyReleased to the right value
   */
  private findKeyDirection(key: string): Vec2 | undefined {
    switch (key) {
      case ArrowKeyState.Up:
        this.keyReleased = ArrowKeyState.Up;
        return DIRECTIONS.north;
      case ArrowKeyState.Down:
        this.keyReleased = ArrowKeyState.Down;
        return DIRECTIONS.south;
      case ArrowKeyState.Left:
        this.keyReleased = ArrowKeyState.Left;
        return DIRECTIONS.west;
      case ArrowKeyState.Right:
        this.keyReleased = ArrowKeyState.Right;
        return DIRECTIONS.east;
      default:
        return undefined;
    }
  }

  private setAccessibleTiles(): void {
    this.accessibleTiles = this.gameCoordinator.getAccessibleTiles();
  }

  private setupSubscriptions(): void {
    this.subscriptions.add(
      this.gameCoordinator.board$.subscribe(board => {
        this.board = board;
        this.setAccessibleTiles();
        this.gameCoordinator.handleIfTurnShouldEnd(this.accessibleTiles);
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.isDebugMode$.subscribe(() => {
        this.setAccessibleTiles();
        this.gameCoordinator.handleIfTurnShouldEnd(this.accessibleTiles);
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.playerMoved$.subscribe(() => {
        this.setAccessibleTiles();
        this.gameCoordinator.handleIfTurnShouldEnd(this.accessibleTiles);
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.doorToggled$.subscribe(() => {
        this.gameCoordinator.handleIfTurnShouldEnd(this.accessibleTiles);
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.turnStarted$.subscribe(() => {
        this.setAccessibleTiles();
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.turnEnded$.subscribe(() => {
        this.setAccessibleTiles();
      })
    );
  }
}
