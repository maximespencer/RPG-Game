import { Injectable } from '@angular/core';
import { ActionService } from '@app/services/game-actions/action.service';
import { PlayerMovesService } from '@app/services/player-moves/player-moves.service';
import { GameStateFacadeService as GameState } from '@app/services/game-state-facade/game-state-facade.service';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
/**
 * Handles all user movement and action operations in a game
 */
export class GameOpsHandlerService {

  constructor(
    private readonly gameState: GameState,
    private readonly playerMovesService: PlayerMovesService,
    private readonly actionService: ActionService,

  ) {}

  get isWaiting() { return this.actionService.isWaitingForResponse; }

  // ==== MOVEMENT OPERATIONS ==== //

  /**
   * Handles a move request (in game board)
   */
  handleMove(direction: Vec2, accessibleTiles: GameTile[]): void {
    const canPlayerRequestMove = this.gameState.isMyTurn && this.gameState.myPlayer.position;
    const hasMovesLeft = accessibleTiles.length > 0;

    if (!canPlayerRequestMove || !hasMovesLeft) return;
    this.playerMovesService.requestMove(this.gameState.roomId, direction);
  }


  /**
   * Handles a debug jump request (in game board)
   */
  handleDebugJump(tileId: string): void {
    if (!this.gameState.isDebugMode || !this.gameState.isMyTurn) return;

    this.playerMovesService.handleJump(
      this.gameState.roomId,
      tileId,
      this.gameState.currentBoard,
    );
  }

  /**
   * Calculates accessible tiles
   */
  getAccessibleTiles(): GameTile[] {
    if (!this.gameState.isMyTurn || !this.gameState.currentPlayer?.position) {
      return [];
    }
    return this.playerMovesService.getAuthoritativeAccessibleTiles(this.gameState.currentBoard);
  }

  /**
   * Checks if a tile is accessible
   */
  // In action mode, a tile the server says can be acted on (door, player, flag...), shown on the board.
  isTileActionable(tile: GameTile): boolean {
    if (!this.gameState.isActionMode || !this.gameState.isMyTurn) return false;
    return this.actionService.actionablePositions.some(
      (position) => position.x === tile.position.x && position.y === tile.position.y,
    );
  }

  isTileAccessible(tile: GameTile, accessibleTiles: GameTile[]): boolean {
    if (accessibleTiles.length === 0) {
      return false;
    }

    return accessibleTiles.some(accessible =>
      accessible.position.x === tile.position.x && accessible.position.y === tile.position.y
    );
  }

  // ==== ACTION OPERATIONS ==== //

  /**
   * Handles an action request on a tile
   */
  handleActionOnTile(tile: GameTile): void {
    const isActionValid = this.gameState.isActionMode && this.gameState.nActionsRemaining > 0;
    if (!this.gameState.isMyTurn || !isActionValid) return;

    const currPlayer = this.gameState.currentPlayer;
    if (!currPlayer) return;

    const roomId = this.gameState.roomId;
    const board = this.gameState.currentBoard;
    const isActionCompleted = this.actionService.hasHandledActionRequest(
      {
        roomId,
        currPlayer,
        tile,
        board,
        isOnSpaceShip: this.gameState.isOnSpaceShip(),
        gameMode: this.gameState.gameMode,
        teams: this.gameState.teams
      }
    );

    // The server consumes the action and confirms the authoritative count.
    // Keep action mode active while the request is pending.
    if (!isActionCompleted) return;

  }


  /**
   * Checks if an action is possible
   */
  isActionPossible(): boolean {
    return this.canActThisTurn() && this.actionService.hasAvailableInteraction();
  }

  private canActThisTurn(): boolean {
    return this.gameState.isMyTurn && this.gameState.nActionsRemaining > 0;
  }
}
