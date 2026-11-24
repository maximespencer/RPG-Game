import 'dart:convert';

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

// Same reserved image as common/constants/map-preview.consts.ts.
const _pendingPreviewImage =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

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
    if (image == _pendingPreviewImage) {
      return const Center(
        child: SizedBox.square(
          dimension: 28,
          child: CircularProgressIndicator(strokeWidth: 3),
        ),
      );
    }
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
