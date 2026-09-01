import { GameTile } from '@common/interfaces/game-tile.interface';

export function isTileEmpty(tile: GameTile): boolean {
    return tile.items.length === 0;
}