import 'package:flutter/material.dart';

enum BoutiqueItemType { gameAvatar, profileAvatar, nameColor }

class BoutiqueItem {
  const BoutiqueItem({
    required this.id,
    required this.type,
    required this.name,
    required this.price,
    this.previewAsset,
    this.colorValue,
  });

  final String id;
  final BoutiqueItemType type;
  final String name;
  final int price;

  /// Game/profile avatar items: the image to preview.
  final String? previewAsset;

  /// Name-color items: the color applied to the username display.
  final Color? colorValue;
}
