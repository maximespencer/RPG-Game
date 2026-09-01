import { TileType } from '@common/enums/tile-type.enum';
import { DragItem } from '@common/interfaces/drag-item.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeleportationData } from '@common/interfaces/teleportation-data.interface';
import { Vec2 } from '@common/interfaces/vec2';

export interface Tile extends DragItem {
    type: TileType,
    position: Vec2;
    item: ObjectItem | null;
    player?: Player,
    teleportationData?: TeleportationData,
}
