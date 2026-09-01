import { TileType } from '@common/enums/tile-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeleportationData } from '@common/interfaces/teleportation-data.interface';
import { Vec2 } from '@common/interfaces/vec2';

export interface GameTile {
    type: TileType,
    position: Vec2;
    items: ObjectItem[];
    player?: Player,
    teleportationData?: TeleportationData,
}
