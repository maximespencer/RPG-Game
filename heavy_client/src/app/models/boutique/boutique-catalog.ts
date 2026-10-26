import { BoutiqueItem } from '@app/models/boutique/boutique-item.model';
import { BOUTIQUE_ITEM_PRICES } from '@common/constants/boutique.const';

/**
 * The boutique's items. Its avatars (13 to 16) are withheld from everyone who has not bought
 * them. Prices come from the server's list, which is what a purchase is charged.
 */
export const BOUTIQUE_CATALOG: BoutiqueItem[] = [
    {
        id: 'game-avatar-nebula',
        type: 'gameAvatar',
        name: 'Nebula Warrior',
        price: BOUTIQUE_ITEM_PRICES['game-avatar-nebula'],
        previewAsset: 'assets/images/avatar13.webp',
    },
    {
        id: 'game-avatar-void',
        type: 'gameAvatar',
        name: 'Void Reaper',
        price: BOUTIQUE_ITEM_PRICES['game-avatar-void'],
        previewAsset: 'assets/images/avatar14.webp',
    },
    {
        id: 'game-avatar-starlight',
        type: 'gameAvatar',
        name: 'Starlight Knight',
        price: BOUTIQUE_ITEM_PRICES['game-avatar-starlight'],
        previewAsset: 'assets/images/avatar15.webp',
    },
    {
        id: 'game-avatar-phantom',
        type: 'gameAvatar',
        name: 'Phantom Specter',
        price: BOUTIQUE_ITEM_PRICES['game-avatar-phantom'],
        previewAsset: 'assets/images/avatar16.webp',
    },

    {
        id: 'profile-avatar-golden',
        type: 'profileAvatar',
        name: 'Golden Explorer',
        price: BOUTIQUE_ITEM_PRICES['profile-avatar-golden'],
        previewAsset: 'assets/profile-avatars/profile13.webp',
    },
    {
        id: 'profile-avatar-crimson',
        type: 'profileAvatar',
        name: 'Crimson Commander',
        price: BOUTIQUE_ITEM_PRICES['profile-avatar-crimson'],
        previewAsset: 'assets/profile-avatars/profile14.webp',
    },
    {
        id: 'profile-avatar-azure',
        type: 'profileAvatar',
        name: 'Azure Sentinel',
        price: BOUTIQUE_ITEM_PRICES['profile-avatar-azure'],
        previewAsset: 'assets/profile-avatars/profile15.webp',
    },
    {
        id: 'profile-avatar-silver',
        type: 'profileAvatar',
        name: 'Silver Vanguard',
        price: BOUTIQUE_ITEM_PRICES['profile-avatar-silver'],
        previewAsset: 'assets/profile-avatars/profile16.webp',
    },

    // Username effects. Their ids are those of the former colors, which the database and the purchases already
    // made know.
    { id: 'name-color-gold', type: 'nameColor', name: 'Blizzard', price: BOUTIQUE_ITEM_PRICES['name-color-gold'], effectClass: 'name-fx-frost' },
    { id: 'name-color-pink', type: 'nameColor', name: 'Galaxy', price: BOUTIQUE_ITEM_PRICES['name-color-pink'], effectClass: 'name-fx-galaxy' },
    {
        id: 'name-color-cyan',
        type: 'nameColor',
        name: 'Thunderstrike',
        price: BOUTIQUE_ITEM_PRICES['name-color-cyan'],
        effectClass: 'name-fx-thunder',
    },
    { id: 'name-color-mint', type: 'nameColor', name: 'Inferno', price: BOUTIQUE_ITEM_PRICES['name-color-mint'], effectClass: 'name-fx-fire' },
];
