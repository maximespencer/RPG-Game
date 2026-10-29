import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'boutique_catalog.dart';
import 'boutique_item.dart';

/// A username drawn with its equipped name-effect item (see [NameEffect]):
/// animated letters, plus particles painted around them. Null, or an id this
/// client does not know, draws a plain [Text] in [style].
class NameEffectText extends StatefulWidget {
  const NameEffectText(
    this.text, {
    super.key,
    required this.itemId,
    this.style,
    this.overflow,
    this.maxLines,
  });

  final String text;

  /// The equipped name-effect item id.
  final String? itemId;
  final TextStyle? style;
  final TextOverflow? overflow;
  final int? maxLines;

  @override
  State<NameEffectText> createState() => _NameEffectTextState();
}

class _NameEffectTextState extends State<NameEffectText>
    with SingleTickerProviderStateMixin {
  static const _frostColors = [
    Color(0xFF7CC8FF),
    Color(0xFFE0F7FF),
    Colors.white,
    Color(0xFFE0F7FF),
    Color(0xFF7CC8FF),
  ];
  static const _galaxyColors = [
    Color(0xFF7B2FF7),
    Color(0xFFF107A3),
    Color(0xFF00D4FF),
    Color(0xFF7B2FF7),
  ];

  late final AnimationController _controller = AnimationController(vsync: this);

  NameEffect? get _effect => nameColorItemFor(widget.itemId)?.nameEffect;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncAnimation();
  }

  @override
  void didUpdateWidget(NameEffectText oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.itemId != widget.itemId) _syncAnimation();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  // Runs the effect's loop, or holds its first frame when there is none or
  // the platform asks for reduced motion.
  void _syncAnimation() {
    final effect = _effect;
    final reduceMotion = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (effect == null || reduceMotion) {
      _controller
        ..stop()
        ..value = 0;
      return;
    }
    _controller.duration = switch (effect) {
      NameEffect.fire => const Duration(milliseconds: 1600),
      NameEffect.frost => const Duration(seconds: 3),
      NameEffect.thunder => const Duration(milliseconds: 2200),
      NameEffect.galaxy => const Duration(seconds: 4),
    };
    if (!_controller.isAnimating) _controller.repeat();
  }

  @override
  Widget build(BuildContext context) {
    final effect = _effect;
    if (effect == null) return _text(widget.style);
    final base = DefaultTextStyle.of(context).style.merge(widget.style);
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final t = _controller.value;
        return CustomPaint(
          foregroundPainter: _ParticlePainter(
            effect: effect,
            t: t,
            text: widget.text,
            style: base,
            maxLines: widget.maxLines,
            textScaler: MediaQuery.textScalerOf(context),
            textDirection: Directionality.of(context),
          ),
          child: _letters(effect, base, t),
        );
      },
    );
  }

  Widget _text(TextStyle? style) => Text(
    widget.text,
    style: style,
    overflow: widget.overflow,
    maxLines: widget.maxLines,
  );

  Widget _letters(NameEffect effect, TextStyle base, double t) {
    switch (effect) {
      case NameEffect.fire:
        // Flames: glows stacked ever higher above the letters, each swaying
        // on its own.
        const flames = [
          Color(0xFFFFE066),
          Color(0xFFFFB703),
          Color(0xFFFB8500),
          Color(0xFFE85D04),
          Color(0xB3D00000),
        ];
        return _text(
          base.copyWith(
            color: const Color(0xFFFFF4C2),
            shadows: [
              const Shadow(color: Colors.white, blurRadius: 2),
              for (var i = 0; i < flames.length; i++)
                Shadow(
                  color: flames[i],
                  offset: Offset(
                    math.sin((t * (i + 2) + i * .3) * 2 * math.pi) * 1.2,
                    -1 -
                        i *
                            2.4 *
                            (1 + .2 * math.sin((t * 3 + i * .2) * 2 * math.pi)),
                  ),
                  blurRadius: 3 + i * 2.5,
                ),
            ],
          ),
        );
      case NameEffect.frost:
        // Ice: a shine sweeping across frozen letters.
        return ShaderMask(
          blendMode: BlendMode.srcIn,
          shaderCallback: (bounds) => LinearGradient(
            colors: _frostColors,
            tileMode: TileMode.repeated,
            transform: _SlideGradient(t),
          ).createShader(bounds),
          child: _text(
            base.copyWith(
              color: Colors.white,
              shadows: const [Shadow(color: Colors.white70, blurRadius: 6)],
            ),
          ),
        );
      case NameEffect.thunder:
        // Charged letters struck by two quick flashes.
        final flash = (t > .6 && t < .63) || (t > .66 && t < .7);
        return _text(
          base.copyWith(
            color: flash ? Colors.white : const Color(0xFFF3E8FF),
            shadows: flash
                ? const [
                    Shadow(color: Colors.white, blurRadius: 4),
                    Shadow(color: Color(0xFF4CC9F0), blurRadius: 10),
                    Shadow(color: Color(0xFF4361EE), blurRadius: 22),
                  ]
                : const [
                    Shadow(color: Color(0xFFC77DFF), blurRadius: 3),
                    Shadow(color: Color(0xFF7B2CBF), blurRadius: 8),
                    Shadow(color: Color(0xFF5A189A), blurRadius: 14),
                  ],
          ),
        );
      case NameEffect.galaxy:
        // A nebula flowing through the letters.
        return ShaderMask(
          blendMode: BlendMode.srcIn,
          shaderCallback: (bounds) => LinearGradient(
            colors: _galaxyColors,
            tileMode: TileMode.repeated,
            transform: _SlideGradient(t),
          ).createShader(bounds),
          child: _text(
            base.copyWith(
              color: Colors.white,
              shadows: const [Shadow(color: Colors.white54, blurRadius: 6)],
            ),
          ),
        );
    }
  }
}

/// The particles around the letters: embers, snow, sparks or stars.
class _ParticlePainter extends CustomPainter {
  _ParticlePainter({
    required this.effect,
    required this.t,
    required this.text,
    required this.style,
    required this.maxLines,
    required this.textScaler,
    required this.textDirection,
  });

  final NameEffect effect;
  final double t;
  final String text;
  final TextStyle style;
  final int? maxLines;
  final TextScaler textScaler;
  final TextDirection textDirection;

  // A stable pseudo-random value in [0, 1) for particle [i].
  static double _rand(int i, int salt) {
    final x = math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return x - x.floorToDouble();
  }

  @override
  void paint(Canvas canvas, Size size) {
    // The text may sit in a wider box: keep the particles on the letters.
    final painter = TextPainter(
      text: TextSpan(text: text, style: style),
      textDirection: textDirection,
      textScaler: textScaler,
      maxLines: maxLines,
    )..layout(maxWidth: size.width);
    final width = math.min(painter.width, size.width);
    final height = size.height;
    painter.dispose();
    final count = (width / 7).clamp(4, 24).round();
    switch (effect) {
      case NameEffect.fire:
        _embers(canvas, width, height, count);
      case NameEffect.frost:
        _snow(canvas, width, height, count);
      case NameEffect.thunder:
        _sparks(canvas, width, height);
      case NameEffect.galaxy:
        _stars(canvas, width, height, count);
    }
  }

  void _embers(Canvas canvas, double width, double height, int count) {
    final paint = Paint()
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, .8);
    for (var i = 0; i < count; i++) {
      final phase = (t * (1 + _rand(i, 3)) + _rand(i, 2)) % 1;
      final x = _rand(i, 1) * width + math.sin((phase + _rand(i, 4)) * 6) * 2;
      final y = height * .8 - phase * (height + 10);
      paint.color = Color.lerp(
        const Color(0xFFFFE066),
        const Color(0xFFD00000),
        phase,
      )!.withValues(alpha: 1 - phase);
      canvas.drawCircle(Offset(x, y), 1.6 * (1 - phase) + .5, paint);
    }
  }

  void _snow(Canvas canvas, double width, double height, int count) {
    final paint = Paint();
    for (var i = 0; i < count; i++) {
      final phase = (t + _rand(i, 2)) % 1;
      final x =
          _rand(i, 1) * width +
          math.sin((phase + _rand(i, 3)) * 2 * math.pi) * 3;
      final y = -6 + phase * (height + 12);
      paint.color = Colors.white.withValues(
        alpha: .9 * math.sin(phase * math.pi),
      );
      canvas.drawCircle(Offset(x, y), .8 + _rand(i, 4) * .8, paint);
    }
  }

  // Small lightning bolts crackling at a new spot every step.
  void _sparks(Canvas canvas, double width, double height) {
    final step = (t * 14).floor();
    final glow = Paint()
      ..color = const Color(0xFF4CC9F0)
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2);
    final core = Paint()
      ..color = Colors.white
      ..strokeWidth = 1
      ..style = PaintingStyle.stroke;
    final bolts = (t > .6 && t < .7) ? 4 : 2;
    for (var i = 0; i < bolts; i++) {
      if (_rand(i, step) < .35) continue;
      var point = Offset(
        _rand(i, step + 50) * width,
        _rand(i, step + 80) < .5 ? -3 : height + 3,
      );
      final down = point.dy < 0 ? 1.0 : -1.0;
      final path = Path()..moveTo(point.dx, point.dy);
      for (var segment = 0; segment < 3; segment++) {
        point += Offset((_rand(segment, step + i) - .5) * 8, down * 3.5);
        path.lineTo(point.dx, point.dy);
      }
      canvas
        ..drawPath(path, glow)
        ..drawPath(path, core);
    }
  }

  void _stars(Canvas canvas, double width, double height, int count) {
    final paint = Paint()
      ..strokeWidth = 1
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i < count; i++) {
      final twinkle = (math.sin((t + _rand(i, 2)) * 2 * math.pi) + 1) / 2;
      final center = Offset(
        _rand(i, 1) * width,
        -5 + _rand(i, 3) * (height + 10),
      );
      final arm = .8 + 2.2 * twinkle;
      paint.color = Colors.white.withValues(alpha: .2 + .8 * twinkle);
      canvas
        ..drawLine(center - Offset(arm, 0), center + Offset(arm, 0), paint)
        ..drawLine(center - Offset(0, arm), center + Offset(0, arm), paint);
    }
  }

  @override
  bool shouldRepaint(_ParticlePainter oldDelegate) =>
      oldDelegate.t != t ||
      oldDelegate.effect != effect ||
      oldDelegate.text != text ||
      oldDelegate.style != style;
}

/// Moves a repeating gradient along its axis by [shift] of its width.
class _SlideGradient extends GradientTransform {
  const _SlideGradient(this.shift);

  final double shift;

  @override
  Matrix4 transform(Rect bounds, {TextDirection? textDirection}) =>
      Matrix4.translationValues(bounds.width * shift, 0, 0);
}
