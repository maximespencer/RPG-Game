import { Injectable } from '@angular/core';
import { MAX_ACTIONS } from '@app/consts/actions-max.conts';
import { SPACESHIP_BONUS } from '@app/consts/spaceship-bonus.consts';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { BonusPlus2 } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Subject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
/**
 * Manages turn state for game
 */
export class TurnStateService {

  nMovesRemaining: number = 0;
  turnPhase: TurnPhase = TurnPhase.Transition;
  isMyTurn: boolean = false;
  isActionMode: boolean = false;
  nActionsRemaining: number = 0;
  spaceshipBonusMoves: number = 0;

  private nMaxMovesValue: number = 0;
  private nMaxActionsValue: number = 0;

  private readonly turnEndedSubject = new Subject<void>();
  readonly turnEnded$ = this.turnEndedSubject.asObservable();

  constructor(private attributeService: AttributeService) {}

  // ==== GETTERS ==== //

  get nMaxMoves(): number { return this.nMaxMovesValue; }

  // ==== TURN OPERATIONS ==== //

  /**
   * Sets all attributes for user's turn start
   */
  startMyTurn(isOnSpaceShip: boolean): void {
    this.nMovesRemaining = this.nMaxMoves;
    this.isActionMode = false;
    this.nActionsRemaining = this.nMaxActionsValue;
    this.isMyTurn = true;
    if (isOnSpaceShip) this.spaceshipBonusMoves = SPACESHIP_BONUS;
  }

  /**
   * Resets attributes at turn end
   */
  endTurn(): void {
    this.isMyTurn = false;
    this.nMovesRemaining = 0;
    this.isActionMode = false;
    this.nActionsRemaining = 0;
    this.spaceshipBonusMoves = 0;

    this.turnEndedSubject.next();
  }

  /**
   * Decreases by 1 action
   */
  decreaseActionsRemaining(): void {
    const currActions = this.nActionsRemaining;
    if (currActions === 0) return;
    this.nActionsRemaining = currActions - 1;
  }

  /**
   * Increases by 1 action
   */
  increaseActionsRemaining(): void {
    const currActions = this.nActionsRemaining;
    if (currActions + 1 >= this.nMaxActionsValue) return;
    this.nActionsRemaining = currActions + 1;
  }

  setActionsRemaining(actions: number): void {
    this.nActionsRemaining = Math.max(0, actions);
  }

  setMovementRemaining(baseMoves: number, bonusMoves: number): void {
    this.nMovesRemaining = Math.max(0, baseMoves);
    this.spaceshipBonusMoves = Math.max(0, bonusMoves);
  }

  // ==== SETTERS === //

  /**
   * Sets moves count
   */
  set nMoves(moves: number) {
    if (moves < 0) return;
    this.nMovesRemaining = moves;
  }

  /**
   * Sets maxMoves count 
   */
  setMaxMoves(bonus: BonusPlus2): void {
    this.nMaxMovesValue = this.attributeService.getSpeedAttribute(bonus);
  }


  /**
   * Sets max actions with game type
   */
  setMaxActions(gameMode: GameType): void {
    this.nMaxActionsValue = MAX_ACTIONS[gameMode];
  }

  /**
   * Sets the game phase
   */
  setTurnPhase(phase: TurnPhase): void {
    this.turnPhase = phase;
  }

  /**
   * Sets can perform action
   */
  setActionMode(bool: boolean): void {
    this.isActionMode = bool;
  }

  /**
   * Sets isMyTurn
   */
  setIsMyTurn(bool: boolean): void {
    this.isMyTurn = bool;
  }
}
