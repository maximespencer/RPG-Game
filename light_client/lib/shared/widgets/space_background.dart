import 'package:flutter/material.dart';

import '../theme/app_palette.dart';

/// Décor commun. Le contenu reste au-dessus des images et reçoit les gestes.
/// The overlay tint comes from [AppPalette] so the same starfield reads as a
/// dark or a light backdrop depending on the active theme.
class SpaceBackground extends StatelessWidget {
  const SpaceBackground({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(
          'assets/background-images/space-background.gif',
          fit: BoxFit.cover,
        ),
        ColoredBox(color: AppPalette.of(context).scaffoldOverlay, child: child),
      ],
    );
  }
}
