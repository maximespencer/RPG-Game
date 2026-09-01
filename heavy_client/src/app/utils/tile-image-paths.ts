import { TileType } from '@common/enums/tile-type.enum';
export const TILE_IMAGES_PATH: Record<TileType, string> = {
    [TileType.Sky]: './assets/tile-images/space-tile.jpg',
    [TileType.Ice]: './assets/tile-images/ice-tile.jpg',
    [TileType.Teleportation]: './assets/tile-images/galaxy-tile-1.jpg',
    [TileType.OpenedDoor]: './assets/tile-images/opened-airlock-tile.png',
    [TileType.ClosedDoor]: './assets/tile-images/closed-airloc-tile.png',
    [TileType.Wall]: './assets/tile-images/wall-tile.jpg',
    [TileType.Moon]: './assets/tile-images/ground-tile.jpg',
};