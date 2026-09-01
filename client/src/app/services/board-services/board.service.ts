import { Injectable } from '@angular/core';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Tile } from '@common/interfaces/tile.interface';

@Injectable({
  providedIn: 'root'
})

export class BoardService {

  /**
   * Generates a new board of given size 
   */
  generateNewBoard(size: BoardSize): Board {
    const tiles: Tile[] = [];

    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const tile: Tile = {
          type: TileType.Moon,
          position: { x: j, y: i },
          item: null,
        };
        tiles.push(tile);
      }
    }
    return { tiles };
  }
}
