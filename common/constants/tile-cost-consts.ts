import { TileType } from '@common/enums/tile-type.enum';

export const TILES_COST: Record<TileType, number> = {
    [TileType.Ice]: 0,
    [TileType.Moon]: 1,
    [TileType.OpenedDoor]: 1,
    [TileType.Sky]: 2,
    [TileType.ClosedDoor]: Infinity,
    [TileType.Teleportation]: 0,
    [TileType.Wall]: Infinity,
};

export const TILE_COST_RIDE: Record<TileType, number> = {
    [TileType.Ice]: Infinity,
    [TileType.Moon]: Infinity,
    [TileType.OpenedDoor]: Infinity,
    [TileType.Sky]: 1,
    [TileType.ClosedDoor]: Infinity,
    [TileType.Teleportation]: Infinity,
    [TileType.Wall]: Infinity,
};

export const SPACESHIP_BONUS_MOVES = 4;
