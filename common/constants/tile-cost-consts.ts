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
