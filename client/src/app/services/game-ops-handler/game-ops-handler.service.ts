import { Injectable } from '@angular/core';
import { PlayerMoveContext } from '@app/interfaces/player-move-context';
import { ActionService } from '@app/services/game-actions/action.service';
import { PlayerMovesService } from '@app/services/player-moves/player-moves.service';
import { GameStateFacadeService as GameState } from '@app/services/game-state-facade/game-state-facade.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { getTeamOfPlayer } from '@app/utils/team.utils';
import { GameType } from '@common/enums/game-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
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
    private readonly tileService: TileService,

  ) {}

  get isWaiting() { return this.actionService.isWaitingForResponse; }
  get isSanctuaryAction() { return this.actionService.isSanctuaryAction; }

  // ==== MOVEMENT OPERATIONS ==== //

  /**
   * Handles a move request (in game board)
   */
  handleMove(direction: Vec2, accessibleTiles: GameTile[], moveType: MoveType): void {
    const playerPosition = this.gameState.myPlayer.position;

    const canPlayerRequestMove = this.gameState.isMyTurn && playerPosition;
    const hasMovesLeft = accessibleTiles.length > 0;

    if (!canPlayerRequestMove || !hasMovesLeft) return;
    const context: PlayerMoveContext = {
      currPosition: playerPosition,
      direction,
      accessibleTiles,
      roomId: this.gameState.roomId,
      tiles: this.gameState.currentBoard.tiles,
      moveType
    };
    this.playerMovesService.handlePlayerMove(
      context
    );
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
    const playerPosition = this.gameState.currentPlayer?.position;
    const board = this.gameState.currentBoard;
    const moves = this.gameState.movesRemaining + this.gameState.bonusMovesRemaining;

    if (!this.gameState.isMyTurn || !playerPosition) {
      return [];
    }
    const moveType = this.gameState.isOnSpaceShip() ? MoveType.Riding : MoveType.ArrowMove;

    return this.playerMovesService.findAllAccessibleTiles(
      moves,
      board,
      playerPosition,
      moveType
    );
  }

  /**
   * Checks if a tile is accessible
   */
  isTileAccessible(tile: GameTile, accessibleTiles: GameTile[]): boolean {
    if (accessibleTiles.length === 0) {
      return false;
    }

    return this.playerMovesService.isTileAccessible(accessibleTiles, tile.position);
  }

  // ==== ACTION OPERATIONS ==== //

  /**
   * Handles an action request on a tile
   */
  handleActionOnTile(tile: GameTile, mode?: SanctuaryMode): void {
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
        sanctuaryAction: mode,
        gameMode: this.gameState.gameMode,
        teams: this.gameState.teams
      }
    );

    if (this.tileService.hasSanctuary(tile)) {
      this.actionService.isSanctuaryAction = true;
      this.actionService.sanctuaryId = this.tileService.getSanctuaryId(tile);
    }

    if (isActionCompleted) {
      if (this.actionService.isFlagTransferAttempt) {
        return;
      }
      this.gameState.decreaseAction();
      this.gameState.setActionMode(false);
    }

  }


  /**
   * Checks if an action is possible
   */
  isActionPossible(): boolean {
    if (!this.canActThisTurn()) return false;

    const position = this.gameState.currentPlayer?.position;
    if (!position) return false;

    const board = this.gameState.currentBoard;
    const neighbors = this.tileService.findNeighboringTiles(position, board);

    const isOnShip = this.gameState.isOnSpaceShip();
    const hasShuttleAction = this.actionService.hasActionableNeighbor(board, position, isOnShip);

    if (hasShuttleAction) return true;

    if (this.gameState.gameMode === GameType.Ctf) {
      return this.hasCtfAction(neighbors);
    }
    return hasShuttleAction;
  }

  private canActThisTurn(): boolean {
    return this.gameState.isMyTurn && this.gameState.nActionsRemaining > 0;
  }

  private hasCtfAction(neighbors: GameTile[]): boolean {
    for (const tile of neighbors) {
      if (this.tileService.isDoorTile(tile.type)) return true;

      if (tile.player && this.canInteractWithPlayer(tile.player)) return true;
    }
    return false;
  }

  private canInteractWithPlayer(targetPlayer: Player): boolean | undefined {
    const myPlayer = this.gameState.currentPlayer;
    if (!myPlayer) return false;

    const myTeam = getTeamOfPlayer(this.gameState.teams, myPlayer.character.characterName);
    const targetTeam = getTeamOfPlayer(this.gameState.teams, targetPlayer.character.characterName);

    const isTeamMates = myTeam !== targetTeam;
    const flagInteraction = targetPlayer.hasFlag || myPlayer.hasFlag;

    return isTeamMates || flagInteraction;
  }

  clearSanctuaryAction() {
    this.actionService.isSanctuaryAction = false;
  }
}
