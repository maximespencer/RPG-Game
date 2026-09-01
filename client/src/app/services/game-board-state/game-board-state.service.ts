import { Injectable } from '@angular/core';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
/**
 * Manages board state of a game
 */
export class GameBoardStateService {

  private readonly boardSubject = new BehaviorSubject<GameBoard>({ tiles: [] });
  boardSize: BoardSize = BoardSize.Small;

  readonly board$: Observable<GameBoard> = this.boardSubject.asObservable();

  /**
   * Get the board's current value
   */
  get currentBoard(): GameBoard {
    return this.boardSubject.value;
  }

  /**
   * Sets the board to a new board
   */
  updateBoard(board: GameBoard): void {
    this.boardSubject.next(structuredClone(board));
  }

}
