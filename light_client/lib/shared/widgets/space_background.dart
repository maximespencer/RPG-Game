import 'package:flutter/material.dart';

import '../theme/app_palette.dart';
import 'orbital_background.dart';

/// Décor commun. Le contenu reste au-dessus des images et reçoit les gestes.
/// The light preference selects the station window; dark keeps the starfield.
class SpaceBackground extends StatelessWidget {
  const SpaceBackground({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (AppPalette.of(context).isOrbital) {
      return OrbitalBackground(child: child);
    }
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
