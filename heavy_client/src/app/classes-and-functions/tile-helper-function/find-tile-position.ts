import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

/**
 *  Finds a tile in an array with its position
 */
export function getTileFromPosition(position: Vec2, tiles: Tile[]): Tile | undefined {
    const foundTile = tiles.find((tile) => tile.position.x === position.x && tile.position.y === position.y);
    return foundTile;
}