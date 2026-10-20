import { Injectable } from '@angular/core';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { GameOpsHandlerService } from '@app/services/game-ops-handler/game-ops-handler.service';
import { GameEventOrchestratorService } from '@app/services/game-orchestrator/game-event-orchestrator.service';
import { GameStateFacadeService as GameState } from '@app/services/game-state-facade/game-state-facade.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { DropInAccepted } from '@common/interfaces/drop-in-accepted.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
/**
 * Coordinates game operation and events
 * Single entry point for game component that reduces coupling
 */
export class GameCoordinatorService {

  constructor(
    private readonly gameState: GameState,
    private readonly eventOrchestrator: GameEventOrchestratorService,
    private readonly opsHandler: GameOpsHandlerService,
  ) {}

  // ==== DATA EXPOSURE ==== //

  readonly isDebugMode$ = this.gameState.isDebugMode$;
  readonly board$ = this.gameState.board$;
  readonly players$ = this.gameState.players$;
  readonly teams$ = this.gameState.teams$;
  readonly turnEnded$ = this.gameState.turnEnded$;

  readonly gameAbandoned$ = this.eventOrchestrator.gameAbandoned$;
  readonly gameTerminated$ = this.eventOrchestrator.gameTerminated$;
  readonly playerMoved$ = this.eventOrchestrator.playerMoved$;
  readonly doorToggled$ = this.eventOrchestrator.doorToggled$;
  readonly turnStarted$ = this.eventOrchestrator.turnStarted$;
  readonly ctfGameOver$ = this.eventOrchestrator.ctfGameOver$;

  get isSanctuaryAction(): boolean { return this.opsHandler.isSanctuaryAction; }
  get roomId(): string { return this.gameState.roomId; }
  get gameMode(): GameType { return this.gameState.gameMode; }
  get myPlayer(): Player { return this.gameState.myPlayer; }
  get currPlayer(): Player | undefined { return this.gameState.currentPlayer; }
  get nextPlayer(): Player | undefined { return this.gameState.nextPlayer; }
  get players(): Player[] { return this.gameState.players; }
  get isOrganizer(): boolean { return this.gameState.isOrganizer; }
  get teams(): TeamInfo[] { return this.gameState.teams; }
  get board(): GameBoard { return this.gameState.currentBoard; }
  get boardSize(): BoardSize { return this.gameState.boardSize; }
  get isMyTurn(): boolean { return this.gameState.isMyTurn; }
  get turnPhase(): TurnPhase { return this.gameState.turnPhase; }
  get isActionMode(): boolean { return this.gameState.isActionMode; }
  get nActionsRemaining(): number { return this.gameState.nActionsRemaining; }
  get nMovesRemaining(): number { return this.gameState.movesRemaining; }
  get bonusMoves(): number { return this.gameState.bonusMovesRemaining; }
  get maxMoves(): number { return this.gameState.maxMoves; }
  get isDebugMode(): boolean { return this.gameState.isDebugMode; }
  get isWaiting() { return this.opsHandler.isWaiting; }
  get sanctuaryStates$() { return this.eventOrchestrator.sanctuaryStates$; }

  // ==== GAME SESSION ==== //

  /**
   * Delegates game initialization to game service
   */
  initGame(game: Game): void {
    this.gameState.initGame(game);
  }

  /**
   * Starts playing a game already running, as the player the server seated: a returning player gets
   * their previous entry back, with its own playerId.
   */
  enterGameInProgress({ game, player, isTurnStarting }: DropInAccepted): void {
    sessionStorage.setItem(SessionStorageKeys.PlayerName, player.character.characterName ?? '');
    this.gameState.initializeMyPlayer(player);
    this.gameState.initGame(game);
    // Joined between the turn events everyone else got: picks the turn up where it is.
    if (!game.currPlayer) return;
    this.gameState.setNextTurn(game.currPlayer);
    if (!isTurnStarting) this.gameState.startTurn();
  }

  /**
   * Delegates listenerInitalization to eventOrchestrator 
   */
  initEventListeners(): void {
    this.eventOrchestrator.initializeListeners();
  }

  /**
   * Cleans up the game session
   */
  cleanupGame(): void {
    this.eventOrchestrator.unsubscribeEvents();
    this.gameState.resetGameState();
    this.eventOrchestrator.resetActionService();
  }

  // ==== DATA SETTERS AND UPDATERS EXPOSURE ==== //
  // delegates to gameState

  initializeMyPlayer(player: Player): void {
    this.gameState.initializeMyPlayer(player);
  }

  increaseAction(): void {
    this.gameState.increaseAction();
  }

  decreaseAction() {
    this.gameState.decreaseAction();
  }

  updateAfterCombat(newBoard: GameBoard, updatedPlayers: Player[]): void {
    this.gameState.updateAfterCombat(newBoard, updatedPlayers);
  }

  activateActionMode(): void {
    this.gameState.setActionMode(true);
    this.eventOrchestrator.requestInteractionState();
  }

  disableActionMode(): void {
    this.gameState.setActionMode(false);
  }

  // ==== USER OPS ==== //
  // Delegates to opsHandler

  handleMove(direction: Vec2, accessibleTiles: GameTile[]): void {
    this.opsHandler.handleMove(direction, accessibleTiles);
  }

  handleDebugJump(tileId: string): void {
    this.opsHandler.handleDebugJump(tileId);
  }

  getAccessibleTiles(): GameTile[] {
    return this.opsHandler.getAccessibleTiles();
  }

  isTileAccessible(tile: GameTile, accessibleTiles: GameTile[]): boolean {
    return this.opsHandler.isTileAccessible(tile, accessibleTiles);
  }

  isOnSpaceShip() {
    return this.gameState.isOnSpaceShip();
  }
  hasUsedSameTypeSanctuary(sanctuaryType: ObjectType | undefined): boolean {
    if (!sanctuaryType) return false;
    return this.eventOrchestrator.hasUsedSameTypeSanctuary(sanctuaryType);
  }
  handleActionOnTile(tile: GameTile): void {
    this.opsHandler.handleActionOnTile(tile);
  }

  // ==== EVENT EMISSIONS ====
  // Delegates to eventOrchestrator

  stopTurn(): void {
    this.eventOrchestrator.endTurn();
  }

  abandonGame(): void {
    this.eventOrchestrator.abandonGame();
  }

  toggleDebugMode(): void {
    this.eventOrchestrator.toggleDebugMode();
  }

  // ==== GAME LOGIC ==== //
  // Uses opshandler, gameState and eventsOrchestrator 

  handleIfTurnShouldEnd(accessibleTiles: GameTile[]): void {
    if (!this.gameState.isMyTurn) return;
    // Board, movement and interaction updates are delivered independently.
    // An empty tile list is transient at turn start and must not end the turn
    // while the server still grants an action to the current player.
    if (this.gameState.nActionsRemaining > 0) return;
    const shouldEnd = this.gameState.shouldTurnEnd(accessibleTiles) && !this.opsHandler.isActionPossible();
    if (shouldEnd) this.stopTurn();
  }

  handleSanctuaryAction(mode: string): void {
    this.eventOrchestrator.sanctuaryAction(mode);

    const accessibleTiles = this.getAccessibleTiles();
    this.handleIfTurnShouldEnd(accessibleTiles);
  }

  clearSanctuaryAction() {
    this.opsHandler.clearSanctuaryAction();
  }

}
