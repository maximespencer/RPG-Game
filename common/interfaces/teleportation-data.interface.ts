import { GameTile } from './game-tile.interface';
import { Tile } from './tile.interface';

export interface TeleportationData {
    sharedId: string,
    pairIndex: number,
    overWrittenTile: GameTile | Tile,
}