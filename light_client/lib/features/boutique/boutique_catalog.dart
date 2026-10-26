import 'boutique_item.dart';

/// The boutique's items, mirroring heavy_client's catalog. The server charges the prices of
/// `common/constants/boutique.const.ts`: change both together.
const boutiqueCatalog = <BoutiqueItem>[
  BoutiqueItem(
    id: 'game-avatar-nebula',
    type: BoutiqueItemType.gameAvatar,
    name: 'Nebula Warrior',
    price: 150,
    previewAsset: 'assets/avatars/avatar13.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-void',
    type: BoutiqueItemType.gameAvatar,
    name: 'Void Reaper',
    price: 200,
    previewAsset: 'assets/avatars/avatar14.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-starlight',
    type: BoutiqueItemType.gameAvatar,
    name: 'Starlight Knight',
    price: 250,
    previewAsset: 'assets/avatars/avatar15.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-phantom',
    type: BoutiqueItemType.gameAvatar,
    name: 'Phantom Specter',
    price: 300,
    previewAsset: 'assets/avatars/avatar16.webp',
  ),

  BoutiqueItem(
    id: 'profile-avatar-golden',
    type: BoutiqueItemType.profileAvatar,
    name: 'Golden Explorer',
    price: 100,
    previewAsset: 'assets/profile-avatars/profile13.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-crimson',
    type: BoutiqueItemType.profileAvatar,
    name: 'Crimson Commander',
    price: 150,
    previewAsset: 'assets/profile-avatars/profile14.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-azure',
    type: BoutiqueItemType.profileAvatar,
    name: 'Azure Sentinel',
    price: 200,
    previewAsset: 'assets/profile-avatars/profile15.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-silver',
    type: BoutiqueItemType.profileAvatar,
    name: 'Silver Vanguard',
    price: 250,
    previewAsset: 'assets/profile-avatars/profile16.webp',
  ),

  BoutiqueItem(
    id: 'name-color-gold',
    type: BoutiqueItemType.nameColor,
    name: 'Blizzard',
    price: 50,
    nameEffect: NameEffect.frost,
  ),
  BoutiqueItem(
    id: 'name-color-pink',
    type: BoutiqueItemType.nameColor,
    name: 'Galaxy',
    price: 75,
    nameEffect: NameEffect.galaxy,
  ),
  BoutiqueItem(
    id: 'name-color-cyan',
    type: BoutiqueItemType.nameColor,
    name: 'Thunderstrike',
    price: 100,
    nameEffect: NameEffect.thunder,
  ),
  BoutiqueItem(
    id: 'name-color-mint',
    type: BoutiqueItemType.nameColor,
    name: 'Inferno',
    price: 125,
    nameEffect: NameEffect.fire,
  ),
];

/// The game avatars sold above (`EXCLUSIVE_GAME_AVATARS` in
/// `common/constants/boutique.const.ts`): only an account that bought one may
/// pick it for a character.
const exclusiveGameAvatars = <String, int>{
  'game-avatar-nebula': 13,
  'game-avatar-void': 14,
  'game-avatar-starlight': 15,
  'game-avatar-phantom': 16,
};

/// The profile avatars sold above (`EXCLUSIVE_PROFILE_AVATARS` in
/// `common/constants/boutique.const.ts`): only an account that bought one may
/// set it on its profile.
const exclusiveProfileAvatars = <String, String>{
  'profile-avatar-golden': 'assets/profile-avatars/profile13.webp',
  'profile-avatar-crimson': 'assets/profile-avatars/profile14.webp',
  'profile-avatar-azure': 'assets/profile-avatars/profile15.webp',
  'profile-avatar-silver': 'assets/profile-avatars/profile16.webp',
};

final Map<String, BoutiqueItem> _nameEffectItems = {
  for (final item in boutiqueCatalog)
    if (item.nameEffect != null) item.id: item,
};

/// The name-effect item of an equipped id (a profile's name_color); null (no
/// effect, or an id this client does not know) leaves the name as it is.
BoutiqueItem? nameColorItemFor(String? itemId) =>
    itemId == null ? null : _nameEffectItems[itemId];
