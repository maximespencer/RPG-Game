import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { gameTile, tile } from './tile-no-item-generator.function.test-utils';

export function makeBoard(size: BoardSize, filler: TileType): Board {
    const tiles: Tile[] = [];
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            tiles.push(tile(x, y, filler));
        }
    }
    return { tiles };
}
export function makeGameBoard(size: BoardSize, filler: TileType): GameBoard {
    const tiles: GameTile[] = [];
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            tiles.push(gameTile(x, y, filler));
        }
    }
    return { tiles };
}