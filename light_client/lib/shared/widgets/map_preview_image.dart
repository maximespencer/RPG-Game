import 'dart:convert';

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

/// A map's preview, as the server stores it: a base64 image, usually a data
/// URL. Shown on the map cards (creation) and the game cards (join).
class MapPreviewImage extends StatelessWidget {
  const MapPreviewImage({
    required this.image,
    this.fit = BoxFit.cover,
    super.key,
  });

  final String image;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) {
    final base64Data = image.contains(',') ? image.split(',').last : image;
    try {
      return Image.memory(
        base64Decode(base64Data),
        fit: fit,
        errorBuilder: (_, error, stackTrace) =>
            const Icon(Icons.broken_image_outlined),
      );
    } on FormatException {
      return const ColoredBox(color: AppTheme.surfaceBright);
    }
  }
}
