import { AvatarEnum } from '../enums/avatar.enum';

export const WALLET_UPDATED_EVENT = 'walletUpdated';

// What the server charges for each boutique item: the clients only display these. The light client
// keeps its own copy in boutique_catalog.dart, which must be changed along with this one.
export const BOUTIQUE_ITEM_PRICES: Readonly<Record<string, number>> = {
    'game-avatar-nebula': 150,
    'game-avatar-void': 200,
    'game-avatar-starlight': 250,
    'game-avatar-phantom': 300,
    'profile-avatar-golden': 100,
    'profile-avatar-crimson': 150,
    'profile-avatar-azure': 200,
    'profile-avatar-silver': 250,
    'name-color-gold': 50,
    'name-color-pink': 75,
    'name-color-cyan': 100,
    'name-color-mint': 125,
};

// Game avatars sold in the boutique: only an account that bought one may pick it for a character.
export const EXCLUSIVE_GAME_AVATARS: Readonly<Record<string, AvatarEnum>> = {
    'game-avatar-nebula': AvatarEnum.Avatar10,
    'game-avatar-void': AvatarEnum.Avatar11,
    'game-avatar-starlight': AvatarEnum.Avatar12,
    'game-avatar-phantom': AvatarEnum.Avatar9,
};
