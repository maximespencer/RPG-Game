export type BoutiqueItemType = 'gameAvatar' | 'profileAvatar' | 'nameColor';

export interface BoutiqueItem {
    id: string;
    type: BoutiqueItemType;
    name: string;
    price: number;
    /** Game/profile avatar items: the image to preview and equip. */
    previewAsset?: string;
    /** Name-color items: the color applied to the username display. */
    colorValue?: string;
}
