import 'package:flutter/material.dart';

import 'boutique_item.dart';

/// Placeholder catalog, mirroring heavy_client's: reuses existing default
/// avatar images (framed as exclusive in the boutique UI) until real
/// exclusive art exists. Prices and names are placeholders too, pending the
/// wallet/economy design.
const boutiqueCatalog = <BoutiqueItem>[
  BoutiqueItem(
    id: 'game-avatar-nebula',
    type: BoutiqueItemType.gameAvatar,
    name: 'Nebula Warrior',
    price: 150,
    previewAsset: 'assets/avatars/avatar10.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-void',
    type: BoutiqueItemType.gameAvatar,
    name: 'Void Reaper',
    price: 200,
    previewAsset: 'assets/avatars/avatar11.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-starlight',
    type: BoutiqueItemType.gameAvatar,
    name: 'Starlight Knight',
    price: 250,
    previewAsset: 'assets/avatars/avatar12.webp',
  ),
  BoutiqueItem(
    id: 'game-avatar-phantom',
    type: BoutiqueItemType.gameAvatar,
    name: 'Phantom Specter',
    price: 300,
    previewAsset: 'assets/avatars/avatar9.webp',
  ),

  BoutiqueItem(
    id: 'profile-avatar-golden',
    type: BoutiqueItemType.profileAvatar,
    name: 'Golden Explorer',
    price: 100,
    previewAsset: 'assets/profile-avatars/profile10.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-crimson',
    type: BoutiqueItemType.profileAvatar,
    name: 'Crimson Commander',
    price: 150,
    previewAsset: 'assets/profile-avatars/profile11.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-azure',
    type: BoutiqueItemType.profileAvatar,
    name: 'Azure Sentinel',
    price: 200,
    previewAsset: 'assets/profile-avatars/profile12.webp',
  ),
  BoutiqueItem(
    id: 'profile-avatar-silver',
    type: BoutiqueItemType.profileAvatar,
    name: 'Silver Vanguard',
    price: 250,
    previewAsset: 'assets/profile-avatars/profile9.webp',
  ),

  BoutiqueItem(
    id: 'name-color-gold',
    type: BoutiqueItemType.nameColor,
    name: 'Neon Gold',
    price: 50,
    colorValue: Color(0xFFFFD60A),
  ),
  BoutiqueItem(
    id: 'name-color-pink',
    type: BoutiqueItemType.nameColor,
    name: 'Plasma Pink',
    price: 75,
    colorValue: Color(0xFFF72585),
  ),
  BoutiqueItem(
    id: 'name-color-cyan',
    type: BoutiqueItemType.nameColor,
    name: 'Cyber Cyan',
    price: 100,
    colorValue: Color(0xFF43EEB2),
  ),
  BoutiqueItem(
    id: 'name-color-mint',
    type: BoutiqueItemType.nameColor,
    name: 'Mint Pulse',
    price: 125,
    colorValue: Color(0xFF64FFDA),
  ),
];
