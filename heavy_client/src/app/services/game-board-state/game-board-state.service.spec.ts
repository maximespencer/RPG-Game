import { TestBed } from '@angular/core/testing';

import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { GameBoardStateService } from './game-board-state.service';

describe('GameBoardStateService', () => {
  let service: GameBoardStateService;

  let mockBoard: GameBoard;

  beforeEach(() => {

    mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    TestBed.configureTestingModule({});
    service = TestBed.inject(GameBoardStateService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return the current board value', () => {
    expect(service.currentBoard).toEqual({ tiles: [] });
    service['boardSubject'].next(mockBoard);
    expect(service.currentBoard).toEqual(mockBoard);
  });

  it('should update the board', () => {
    service.updateBoard(mockBoard);
    expect(service.currentBoard).toEqual(mockBoard);
  });
});
