import { TestBed } from '@angular/core/testing';

import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { BoardService } from './board.service';

describe('BoardService', () => {
  let service: BoardService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(BoardService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should generate a new board with only sky tiles', () => {
    const size: BoardSize = BoardSize.Small;
    const board: Board = service.generateNewBoard(size);

    expect(board.tiles.length).toEqual(size * size);
    for (let i = 0; i < (size * size); i++) {
      expect(board.tiles[i].type).toBe(TileType.Moon);
    }

  });
});
