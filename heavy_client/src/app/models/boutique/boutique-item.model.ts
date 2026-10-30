export type BoutiqueItemType = 'gameAvatar' | 'profileAvatar' | 'nameColor';

export interface BoutiqueItem {
    id: string;
    type: BoutiqueItemType;
    name: string;
    price: number;
    /** Game/profile avatar items: the image to preview and equip. */
    previewAsset?: string;
    /** Name-effect items: the class (styles.scss) that draws the effect on the username display. */
    effectClass?: string;
}
