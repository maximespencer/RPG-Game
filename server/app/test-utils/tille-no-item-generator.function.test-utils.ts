import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';

export function gameTile(x: number, y: number, type: TileType): GameTile {
    return { position: { x, y }, type, items: [] };
}