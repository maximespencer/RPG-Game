import { ObjectType } from '@common/enums/object-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
/**
 * Returns if item type if in tile
 * @param itemType the item type we are looking for in the items array
 * @returns returns true if found, false otherwise
 */
export function hasItem(itemType: ObjectType, tile: GameTile): boolean {
    return tile.items.some(item => item.type === itemType);
}
