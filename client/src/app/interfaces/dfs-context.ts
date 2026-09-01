import { MoveType } from '@common/enums/move-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';

/**
 * Context object for the dfs used to calculate accessible tiles.
 * This contains all the information needed for a single recursive call of `dfsTiles` in playerMoveService.
 * 
 * @property tile - The current tile being explored.
 * @property nMoves - Number of remaining moves available from this tile.
 * @property board - The board containing all tiles.
 * @property visitedTiles - Map of tile positions to the maximum remaining moves when last visited.
 * @property accessibleTiles - Array accumulating all tiles reachable so far.
 * @property moveType - Optional type of move affecting tile costs.
 */
export interface DfsContext {
    tile: GameTile,
    nMoves: number,
    board: GameBoard,
    visitedTiles: Map<string, number>,
    accessibleTiles: GameTile[],
    moveType?: MoveType
}