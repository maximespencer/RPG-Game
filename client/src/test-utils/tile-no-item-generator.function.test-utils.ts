import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';

export function tile(x: number, y: number, type: TileType): Tile {
    return { position: { x, y }, type, item: null };
}
export function gameTile(x: number, y: number, type: TileType): GameTile {
    return { position: { x, y }, type, items: [] };
}