enum BoutiqueItemType { gameAvatar, profileAvatar, nameColor }

/// The special effect a name-effect item draws on the username it is equipped
/// on (see `NameEffectText`).
enum NameEffect { fire, frost, thunder, galaxy }

class BoutiqueItem {
  const BoutiqueItem({
    required this.id,
    required this.type,
    required this.name,
    required this.price,
    this.previewAsset,
    this.nameEffect,
  });

  final String id;
  final BoutiqueItemType type;
  final String name;
  final int price;

  /// Game/profile avatar items: the image to preview.
  final String? previewAsset;

  /// Name-effect items: the effect drawn on the username display.
  final NameEffect? nameEffect;
}
