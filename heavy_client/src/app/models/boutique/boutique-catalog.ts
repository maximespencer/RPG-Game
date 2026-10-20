import { BoutiqueItem } from '@app/models/boutique/boutique-item.model';

/**
 * Placeholder catalog: reuses existing default avatar images (framed as exclusive in
 * the boutique UI) until real exclusive art exists. Prices and names are placeholders
 * too, pending the wallet/economy design.
 */
export const BOUTIQUE_CATALOG: BoutiqueItem[] = [
    { id: 'game-avatar-nebula', type: 'gameAvatar', name: 'Nebula Warrior', price: 150, previewAsset: 'assets/images/avatar10.webp' },
    { id: 'game-avatar-void', type: 'gameAvatar', name: 'Void Reaper', price: 200, previewAsset: 'assets/images/avatar11.webp' },
    { id: 'game-avatar-starlight', type: 'gameAvatar', name: 'Starlight Knight', price: 250, previewAsset: 'assets/images/avatar12.webp' },
    { id: 'game-avatar-phantom', type: 'gameAvatar', name: 'Phantom Specter', price: 300, previewAsset: 'assets/images/avatar9.webp' },

    {
        id: 'profile-avatar-golden',
        type: 'profileAvatar',
        name: 'Golden Explorer',
        price: 100,
        previewAsset: 'assets/profile-avatars/profile10.webp',
    },
    {
        id: 'profile-avatar-crimson',
        type: 'profileAvatar',
        name: 'Crimson Commander',
        price: 150,
        previewAsset: 'assets/profile-avatars/profile11.webp',
    },
    {
        id: 'profile-avatar-azure',
        type: 'profileAvatar',
        name: 'Azure Sentinel',
        price: 200,
        previewAsset: 'assets/profile-avatars/profile12.webp',
    },
    {
        id: 'profile-avatar-silver',
        type: 'profileAvatar',
        name: 'Silver Vanguard',
        price: 250,
        previewAsset: 'assets/profile-avatars/profile9.webp',
    },

    { id: 'name-color-gold', type: 'nameColor', name: 'Neon Gold', price: 50, colorValue: '#ffd60a' },
    { id: 'name-color-pink', type: 'nameColor', name: 'Plasma Pink', price: 75, colorValue: 'var(--warning-pink)' },
    { id: 'name-color-cyan', type: 'nameColor', name: 'Cyber Cyan', price: 100, colorValue: 'var(--neon-blue)' },
    { id: 'name-color-mint', type: 'nameColor', name: 'Mint Pulse', price: 125, colorValue: '#64ffda' },
];
