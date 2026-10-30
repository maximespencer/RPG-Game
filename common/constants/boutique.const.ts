import { AvatarEnum } from '../enums/avatar.enum';
import { ProfileAvatarEnum } from '../enums/profile-avatar.enum';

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

// Adding an item: its price above, its entry below (avatars, colors), its row in the
// boutique_restricted_values table (profile avatars, colors; see migration 0012), and its entry in
// both clients' catalogs (boutique-catalog.ts, boutique_catalog.dart).

// Game avatars sold in the boutique: only an account that bought one may pick it for a character.
export const EXCLUSIVE_GAME_AVATARS: Readonly<Record<string, AvatarEnum>> = {
    'game-avatar-nebula': AvatarEnum.Avatar13,
    'game-avatar-void': AvatarEnum.Avatar14,
    'game-avatar-starlight': AvatarEnum.Avatar15,
    'game-avatar-phantom': AvatarEnum.Avatar16,
};

// Profile avatars sold in the boutique: only an account that bought one may set it on its profile.
export const EXCLUSIVE_PROFILE_AVATARS: Readonly<Record<string, ProfileAvatarEnum>> = {
    'profile-avatar-golden': ProfileAvatarEnum.Profile13,
    'profile-avatar-crimson': ProfileAvatarEnum.Profile14,
    'profile-avatar-azure': ProfileAvatarEnum.Profile15,
    'profile-avatar-silver': ProfileAvatarEnum.Profile16,
};

// Username colors sold in the boutique. A profile's name_color is one of these ids, or null for the
// default color; each client turns the id into its color.
export const NAME_COLOR_ITEM_IDS: readonly string[] = ['name-color-gold', 'name-color-pink', 'name-color-cyan', 'name-color-mint'];
