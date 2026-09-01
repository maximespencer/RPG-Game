import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';

export function getNumTileType(tileType: TileType, tiles: GameTile[]): number {
    return tiles.filter(tile => tile.type === tileType).length;
}