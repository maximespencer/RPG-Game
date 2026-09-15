import 'package:flutter/material.dart';

/// Décor commun. Le contenu reste au-dessus des images et reçoit les gestes.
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
        ColoredBox(color: Colors.black.withValues(alpha: 0.3), child: child),
      ],
    );
  }
}
