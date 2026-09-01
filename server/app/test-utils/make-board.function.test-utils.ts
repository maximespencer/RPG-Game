import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { gameTile } from './tille-no-item-generator.function.test-utils';

export function makeGameBoard(size: BoardSize, filler: TileType): GameBoard {
    const tiles: GameTile[] = [];
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            tiles.push(gameTile(x, y, filler));
        }
    }
    return { tiles };
}