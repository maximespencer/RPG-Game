import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Static station window: no animation controller, images or network requests.
/// The same horizon, orbital rings and navigation grid appear in Angular.
class OrbitalBackground extends StatelessWidget {
  const OrbitalBackground({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      const Positioned.fill(
        child: ExcludeSemantics(
          child: IgnorePointer(
            child: RepaintBoundary(
              child: CustomPaint(painter: _OrbitalPainter()),
            ),
          ),
        ),
      ),
      child,
    ],
  );
}

class _OrbitalPainter extends CustomPainter {
  const _OrbitalPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRect(
      rect,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFF8F3E7), Color(0xFFEAF2F5), Color(0xFFCADFE7)],
        ).createShader(rect),
    );
    final sun = Offset(size.width * 0.85, size.height * 0.12);
    canvas.drawCircle(
      sun,
      size.longestSide * 0.45,
      Paint()
        ..shader =
            const RadialGradient(colors: [Color(0x66E3A64B), Color(0x00E3A64B)])
                .createShader(
                  Rect.fromCircle(center: sun, radius: size.longestSide * 0.45),
                ),
    );

    final grid = Paint()
      ..color = const Color(0x101B607A)
      ..strokeWidth = 1;
    for (double x = 0; x < size.width; x += 48) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), grid);
    }
    for (double y = 0; y < size.height; y += 48) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }

    final center = Offset(size.width * 0.86, size.height * 1.39);
    final radius = math.max(size.width * 0.46, size.height * 0.72);
    final planet = Rect.fromCircle(center: center, radius: radius);
    canvas.drawCircle(
      center,
      radius + 10,
      Paint()..color = const Color(0x40E3A64B),
    );
    canvas.drawCircle(
      center,
      radius,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFA7D4DF), Color(0xFF467C92)],
        ).createShader(planet),
    );
    final orbit = Paint()
      ..color = const Color(0x331B607A)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    canvas.drawOval(
      Rect.fromCenter(
        center: center,
        width: radius * 2.5,
        height: radius * 2.1,
      ),
      orbit,
    );
    canvas.drawOval(
      Rect.fromCenter(
        center: center,
        width: radius * 2.7,
        height: radius * 2.3,
      ),
      orbit,
    );

    final marks = Paint()
      ..color = const Color(0x661B607A)
      ..strokeWidth = 2;
    for (final point in [
      Offset(size.width * 0.12, size.height * 0.23),
      Offset(size.width * 0.72, size.height * 0.31),
    ]) {
      canvas.drawLine(
        point - const Offset(6, 0),
        point + const Offset(6, 0),
        marks,
      );
      canvas.drawLine(
        point - const Offset(0, 6),
        point + const Offset(0, 6),
        marks,
      );
    }
    // Station frame: inset rails, cyan status strip and an amber corner.
    canvas.drawLine(const Offset(16, 16), Offset(size.width - 16, 16), marks);
    canvas.drawLine(
      Offset(16, size.height - 16),
      Offset(size.width - 16, size.height - 16),
      marks,
    );
    canvas.drawRect(
      const Rect.fromLTWH(16, 16, 96, 4),
      Paint()..color = const Color(0xFF32C1C8),
    );
    canvas.drawRect(
      Rect.fromLTWH(size.width - 80, 16, 64, 4),
      Paint()..color = const Color(0xFFE3A64B),
    );
  }

  @override
  bool shouldRepaint(covariant _OrbitalPainter oldDelegate) => false;
}
