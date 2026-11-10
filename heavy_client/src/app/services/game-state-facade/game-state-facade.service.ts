import { Injectable } from '@angular/core';
import { hasItem } from '@app/classes-and-functions/tile-helper-function/tile-items-type';
import { SPACESHIP_BONUS } from '@app/consts/spaceship-bonus.consts';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { GameBoardStateService } from '@app/services/game-board-state/game-board-state.service';
import { PlayerStateService } from '@app/services/player-state/player-state.service';
import { TurnStateService } from '@app/services/turn-state/turn-state.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})

/**
 * Facade for game state service that unifies and simplifies them
 * Other services and components will only interact with this
 */
export class GameStateFacadeService {


  roomId: string = '';
  private gameModeValue: GameType = GameType.Classic;
  // Chosen in the waiting room, frozen once the game starts.
  private isDropInDropOutValue = false;
  private readonly isDebugModeSubject = new BehaviorSubject<boolean>(false);


  readonly isDebugMode$ = this.isDebugModeSubject.asObservable();
  readonly board$ = this.boardState.board$;
  readonly players$ = this.playerState.players$;
  readonly teams$ = this.playerState.teams$;
  readonly turnEnded$ = this.turnState.turnEnded$;

  constructor(
    private readonly boardState: GameBoardStateService,
    private readonly playerState: PlayerStateService,
    private readonly turnState: TurnStateService,
  ) {}

  // ===== GETTERS ==== //
  get gameMode(): GameType { return this.gameModeValue; }
  get isDropInDropOut(): boolean { return this.isDropInDropOutValue; }
  get isDebugMode(): boolean { return this.isDebugModeSubject.value; }
  get myPlayer(): Player { return this.playerState.myPlayer; }
  get currentPlayer(): Player { return this.playerState.currentPlayer; }
  get nextPlayer(): Player | undefined { return this.playerState.nextPlayer; }
  get players(): Player[] { return this.playerState.players; }
  get isOrganizer(): boolean { return this.playerState.isOrganizer; }
  get teams(): TeamInfo[] { return this.playerState.teams; }
  get currentBoard(): GameBoard { return this.boardState.currentBoard; }
  get boardSize(): BoardSize { return this.boardState.boardSize; }
  get isMyTurn(): boolean { return this.turnState.isMyTurn; }
  get turnPhase(): TurnPhase { return this.turnState.turnPhase; }
  get movesRemaining(): number { return this.turnState.nMovesRemaining; }
  get bonusMovesRemaining(): number { return this.turnState.spaceshipBonusMoves; }
  get maxMoves(): number { return this.turnState.nMaxMoves; }
  get isActionMode(): boolean { return this.turnState.isActionMode; }
  get nActionsRemaining(): number { return this.turnState.nActionsRemaining; }

  /**
   * initializes myPlayer
   */
  initializeMyPlayer(player: Player): void {
    this.playerState.initializeMyPlayer(player);
  }

  /**
   * Initializes from a game object :
   * board
   * players
   * debug mode
   */
  initGame(game: Game): void {
    this.boardState.boardSize = game.boardSize;
    this.roomId = game.roomId;
    this.boardState.updateBoard(game.board);
    this.gameModeValue = game.gameMode;
    this.isDropInDropOutValue = !!game.isDropInDropOut;

    this.playerState.setPlayers(game.players);
    const myPlayer = this.playerState.findPlayerInList(this.playerState.myPlayer.playerId, game.players);
    if (myPlayer) this.playerState.initializeMyPlayer(myPlayer);

    const teams: TeamInfo[] = game.teams ?? [];
    this.playerState.setTeams(structuredClone(teams));

    this.turnState.setMaxActions(game.gameMode);
    this.turnState.setMaxMoves(this.myPlayer.character.bonusPlus2);
    this.turnState.nMoves = this.turnState.nMaxMoves;
    this.turnState.spaceshipBonusMoves = 0;

    if (game.currPlayer) this.playerState.setCurrentPlayer(game.currPlayer);

    // A player dropping into a game already in debug mode must see it as such.
    this.isDebugModeSubject.next(!!game.isDebug);

  }

  /**
  * Toggles debug mode
  */
  toggleDebugMode(): boolean {
    const newState = !this.isDebugModeSubject.value;
    this.isDebugModeSubject.next(newState);
    return newState;
  }

  /**
   * Sets next turn
   */
  setNextTurn(player: Player): void {
    this.playerState.setNextPlayer(player);
    this.turnState.setTurnPhase(TurnPhase.Transition);
    this.turnState.setIsMyTurn(false);
  }

  /**
   * Sets a new turn
   */
  startTurn(): void {
    this.turnState.setTurnPhase(TurnPhase.Turn);
    if (!this.nextPlayer) return;
    this.playerState.setCurrentPlayer(this.nextPlayer);
    const isMyTurnNow = this.nextPlayer.playerId === this.myPlayer.playerId;
    this.turnState.setIsMyTurn(isMyTurnNow);
    if (isMyTurnNow) this.turnState.startMyTurn(this.isOnSpaceShip());
  }

  /**
   * Sets attributes for endingTurn
   */
  endTurn(): void {
    this.turnState.endTurn();
  }

  /**
   * Checks if a turn should end
   */
  shouldTurnEnd(accessibleTiles: GameTile[]): boolean {
    const isMoveLeft = accessibleTiles.length > 0;

    const shouldEnd =
      this.isMyTurn &&
      !this.isDebugMode &&
      !isMoveLeft;

    return shouldEnd;
  }

  /**
   * Updates game values after currentPlayer moves
   */
  updateAfterMove(
    newBoard: GameBoard,
    newPosition: Vec2,
    moveType: MoveType,
    moveCalculator: (currentMoves: number, position: Vec2, tiles: GameTile[]) => number,
  ): void {

    const currentPlayer = this.playerState.currentPlayer;
    this.playerState.updatePlayerPosition(currentPlayer.playerId, newPosition);
    this.boardState.updateBoard(newBoard);


    if (!this.turnState.isMyTurn) {
      this.updatesGame(newBoard, newPosition);
      return;
    }

    switch (moveType) {

      case MoveType.BoardedSpaceship:
        this.turnState.spaceshipBonusMoves = SPACESHIP_BONUS;
        break;

      case MoveType.UnboardSpaceship:
      case MoveType.DebugJump:
        this.turnState.spaceshipBonusMoves = 0;
        break;

      case MoveType.ArrowMove: {
        const currentMoves = this.turnState.nMovesRemaining;
        const newMoveCount = moveCalculator(currentMoves, newPosition, newBoard.tiles);
        this.turnState.nMoves = Math.max(newMoveCount, 0);
        break;
      }

      case MoveType.Riding: {
        const bonusMoves = this.turnState.spaceshipBonusMoves ?? 0;
        const newMoveCount = moveCalculator(bonusMoves, newPosition, newBoard.tiles);

        if (newMoveCount > 0) {
          // Still have bonus moves left
          this.turnState.spaceshipBonusMoves = newMoveCount;
        } else {
          // Bonus exhausted, fallback to main pool
          this.turnState.spaceshipBonusMoves = 0;
          const mainPoolMoves = Math.max((this.turnState.nMovesRemaining ?? 0) + newMoveCount, 0);
          this.turnState.nMoves = mainPoolMoves;
        }

        break;
      }

    }

    this.updatesGame(newBoard, newPosition);

  }

  updatesGame(newBoard: GameBoard, newPosition: Vec2) {
    const currentPlayer = this.playerState.currentPlayer;
    this.playerState.updatePlayerPosition(currentPlayer.playerId, newPosition);
    this.boardState.updateBoard(newBoard);
  }

  /**
   * Returns true if my player is currently on a spaceship tile
   */
  isOnSpaceShip(): boolean {
    const player = this.myPlayer;
    const playerPos = player?.position;
    if (!playerPos) return false;

    const board = this.currentBoard;
    if (!board.tiles) return false;

    const currentTile = board.tiles.find(tile =>
      tile.position.x === playerPos.x &&
      tile.position.y === playerPos.y
    );
    if (!currentTile) return false;

    return hasItem(ObjectType.Shuttle, currentTile);
  }

  /**
   * Updates game values after combat
   */
  updateAfterCombat(newBoard: GameBoard, updatedPlayers: Player[]): void {
    this.boardState.updateBoard(newBoard);
    this.playerState.updatePlayersAfterCombat(updatedPlayers);
    if (!this.isOnSpaceShip()) this.turnState.spaceshipBonusMoves = 0;
  }

  /**
   * Calls decrease action
   */
  decreaseAction(): void {
    this.turnState.decreaseActionsRemaining();
  }

  setActionsRemaining(actions: number): void {
    this.turnState.setActionsRemaining(actions);
  }

  setMovementRemaining(baseMoves: number, bonusMoves: number): void {
    this.turnState.setMovementRemaining(baseMoves, bonusMoves);
  }

  updateAfterServerMove(newBoard: GameBoard, newPosition: Vec2): void {
    const currentPlayer = this.playerState.currentPlayer;
    this.playerState.updatePlayerPosition(currentPlayer.playerId, newPosition);
    this.boardState.updateBoard(newBoard);
    if (!this.turnState.isMyTurn) this.updatesGame(newBoard, newPosition);
  }

  /**
   * Calls increase action
   */
  increaseAction(): void {
    this.turnState.increaseActionsRemaining();
  }

  /**
   * Splits players in teams
   */
  splitPlayerInTeams(): void {
    if (this.gameMode === GameType.Ctf) this.playerState.splitPlayersInTeams();
  }

  // ==== SETTERS ==== //

  setPlayers(players: Player[]): void {
    this.playerState.setPlayers(players);
  }

  setTeams(teams: TeamInfo[]): void {
    this.playerState.setTeams(structuredClone(teams));
  }

  updateBoard(board: GameBoard): void {
    this.boardState.updateBoard(board);
  }

  updateDebugMode(newState: boolean): void {
    this.isDebugModeSubject.next(newState);
  }

  setActionMode(isMode: boolean): void {
    this.turnState.setActionMode(isMode);
  }

  resetGameState(): void {
    this.turnState.setTurnPhase(TurnPhase.Transition);
    this.turnState.setIsMyTurn(false);
    this.turnState.setActionMode(false);
  }

}
