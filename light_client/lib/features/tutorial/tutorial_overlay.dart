import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/theme/app_palette.dart';
import '../chat/chat_shell.dart';
import 'tutorial_controller.dart';
import 'tutorial_step.dart';
import 'tutorial_target.dart';

const _guideSprite = 'assets/avatars/avatar1.webp';

// The guide's artwork is shared; the briefing panel follows the account theme.
// It stays opaque above the dimmed screen to keep the briefing readable.
const _ink = Color(0xFFEDEBFF);
const _inkMuted = Color(0x99EDEBFF);
const _panel = Color(0xF20D0A26);
const _dim = Color(0xA6000000);

/// The retro hard shadow under the box, nameplate and buttons: black on the
/// dark theme, the palette's soft ink on Aurore orbitale.
BoxShadow _hardShadow(BuildContext context, double offset) {
  final palette = AppPalette.of(context);
  return BoxShadow(
    color: palette.isOrbital ? palette.shadow : Colors.black,
    offset: Offset(offset, offset),
  );
}

// How long the guide takes per character of a line.
const _typingPace = Duration(milliseconds: 28);

/// The tutorial, drawn over the real app (mounted above the navigator in
/// `InvasionApp.builder`): the screen is dimmed but for what the guide talks
/// about, and taps only reach the guide's own controls.
class TutorialOverlay extends StatefulWidget {
  const TutorialOverlay({super.key});

  @override
  State<TutorialOverlay> createState() => _TutorialOverlayState();
}

class _TutorialOverlayState extends State<TutorialOverlay>
    with TickerProviderStateMixin {
  TutorialStep? _step;
  Rect? _spot;
  bool _tracking = false;
  bool _scrolled = false;

  // The guide steps in once, when the tutorial opens.
  late final AnimationController _entrance = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 500),
  );

  // What the guide talks about pulses a few times when the step comes up.
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2100),
    value: 1,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final step = TutorialScope.maybeOf(context)?.step;
    if (step == _step) return;
    final opening = _step == null;
    _step = step;
    _spot = null;
    _scrolled = false;
    if (step == null) {
      _entrance.value = 0;
      return;
    }
    final still = MediaQuery.disableAnimationsOf(context);
    if (still) {
      _entrance.value = 1;
    } else {
      if (opening) _entrance.forward(from: 0);
      _pulse.forward(from: 0);
    }
    _track();
  }

  @override
  void dispose() {
    _entrance.dispose();
    _pulse.dispose();
    super.dispose();
  }

  // Follows the spot after every frame the app draws anyway (a page sliding
  // in, a list loading, a scroll), without asking for frames of its own.
  void _track() {
    if (_tracking) return;
    _tracking = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _tracking = false;
      if (!mounted || _step == null) return;
      _measure(_step!);
      _track();
    });
  }

  void _measure(TutorialStep step) {
    final overlay = context.findRenderObject();
    if (overlay is! RenderBox || !overlay.hasSize) return;
    final target = switch (step.spot) {
      final spot? => TutorialTarget.find(spot),
      null => null,
    };
    Rect? rect;
    if (target != null) {
      if (!_scrolled) {
        _scrolled = true;
        Scrollable.ensureVisible(
          target,
          alignment: 0.5,
          duration: const Duration(milliseconds: 300),
        );
      }
      final box = target.findRenderObject()! as RenderBox;
      final topLeft = overlay.globalToLocal(box.localToGlobal(Offset.zero));
      rect = (topLeft & box.size).inflate(6);
    }
    if (rect != _spot) setState(() => _spot = rect);
  }

  @override
  Widget build(BuildContext context) {
    final step = _step;
    if (step == null) return const SizedBox.shrink();
    final tutorial = TutorialScope.maybeOf(context)!;
    final spot = _spot;
    return LayoutBuilder(
      builder: (context, box) {
        // Big enough to read as a character, small enough to leave the
        // screen in view.
        final guideSize = math.min(
          (box.maxHeight * 0.3).clamp(80.0, 220.0),
          box.maxWidth * 0.24,
        );
        final atTop = _briefingGoesOnTop(box.biggest, guideSize);
        // With the chat open, the guide stands beside it rather than over
        // it, when the screen is wide enough for both.
        final besideChat =
            step.opensChat && box.maxWidth - chatDrawerWidth >= 600;
        // Above the navigator, so no page's Material to draw the buttons on.
        return Material(
          type: MaterialType.transparency,
          child: Stack(
            fit: StackFit.expand,
            children: [
              // Swallows every tap meant for the app underneath.
              GestureDetector(
                key: const ValueKey('tutorial-blocker'),
                behavior: HitTestBehavior.opaque,
                onTap: () {},
                child: CustomPaint(painter: _SpotlightPainter(spot)),
              ),
              if (spot != null)
                Positioned.fromRect(
                  rect: spot,
                  child: IgnorePointer(
                    child: AnimatedBuilder(
                      animation: _pulse,
                      builder: (context, _) {
                        // Three beats, ending fully lit.
                        final beat =
                            0.5 + 0.5 * math.cos(_pulse.value * 6 * math.pi);
                        return DecoratedBox(
                          key: const ValueKey('tutorial-spot'),
                          decoration: BoxDecoration(
                            border: Border.all(
                              color: AppPalette.of(context).solar
                                  .withValues(alpha: 0.45 + 0.55 * beat),
                              width: 3 + 2 * beat,
                            ),
                            borderRadius: BorderRadius.circular(6),
                          ),
                        );
                      },
                    ),
                  ),
                ),
              SafeArea(
                minimum: EdgeInsets.only(
                  right: besideChat ? chatDrawerWidth : 0,
                ),
                child: AnimatedAlign(
                  duration: const Duration(milliseconds: 250),
                  curve: Curves.easeOut,
                  alignment: atTop
                      ? Alignment.topCenter
                      : Alignment.bottomCenter,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 900),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: _Briefing(
                        // A new step restarts the line from its first letter.
                        key: ValueKey(step),
                        tutorial: tutorial,
                        step: step,
                        guideSize: guideSize,
                        maxLineHeight: box.maxHeight * 0.22,
                        entrance: _entrance,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  /// The guide stands at the bottom, unless that would hide more of what it
  /// points at than standing at the top.
  bool _briefingGoesOnTop(Size size, double guideSize) {
    final spot = _spot;
    if (spot == null) return false;
    final band = math.min(size.height * 0.5, guideSize + 180);
    double hidden(Rect area) {
      final overlap = spot.intersect(area);
      return overlap.isEmpty ? 0 : overlap.width * overlap.height;
    }

    final top = hidden(Rect.fromLTWH(0, 0, size.width, band));
    final bottom = hidden(
      Rect.fromLTWH(0, size.height - band, size.width, band),
    );
    return bottom > top;
  }
}

/// Dims the screen everywhere but [spot].
class _SpotlightPainter extends CustomPainter {
  const _SpotlightPainter(this.spot);

  final Rect? spot;

  @override
  void paint(Canvas canvas, Size size) {
    final dimmed = Path()..addRect(Offset.zero & size);
    if (spot case final spot?) {
      dimmed
        ..addRRect(RRect.fromRectAndRadius(spot, const Radius.circular(6)))
        ..fillType = PathFillType.evenOdd;
    }
    canvas.drawPath(dimmed, Paint()..color = _dim);
  }

  @override
  bool shouldRepaint(_SpotlightPainter oldDelegate) => oldDelegate.spot != spot;
}

/// The guide standing at the left of a game dialog box. Everything the
/// player reads or taps sits inside the box, clear of the guide: the title,
/// step counter and close button on top, the line said one letter at a time,
/// then the dots and Back / Next. A tap on the line says it all at once.
class _Briefing extends StatefulWidget {
  const _Briefing({
    super.key,
    required this.tutorial,
    required this.step,
    required this.guideSize,
    required this.maxLineHeight,
    required this.entrance,
  });

  final TutorialController tutorial;
  final TutorialStep step;
  final double guideSize;
  final double maxLineHeight;
  final Animation<double> entrance;

  @override
  State<_Briefing> createState() => _BriefingState();
}

class _BriefingState extends State<_Briefing>
    with SingleTickerProviderStateMixin {
  late final AnimationController _typing = AnimationController(vsync: this);
  String _line = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final line = tutorialStepBody(AppLocalizations.of(context), widget.step);
    if (line == _line) return;
    _line = line;
    if (MediaQuery.disableAnimationsOf(context)) {
      _typing.value = 1;
    } else {
      _typing.duration = _typingPace * line.length;
      _typing.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _typing.dispose();
    super.dispose();
  }

  void _sayItAll() => _typing.value = 1;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final guide = widget.guideSize;
    // The box starts under the guide's middle; its content starts past the
    // guide's right side.
    final boxLeft = guide * 0.62;
    final contentLeft = guide * 0.3 + 12;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          // Full width whatever the line's length, so the box (and the guide
          // standing on it) never jumps between steps.
          width: double.infinity,
          constraints: BoxConstraints(minHeight: guide * 0.6),
          margin: EdgeInsets.only(left: boxLeft, top: 14),
          decoration: BoxDecoration(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).surface
                : _panel,
            border: Border.fromBorderSide(
              BorderSide(color: AppPalette.of(context).primary, width: 3),
            ),
            boxShadow: [_hardShadow(context, 4)],
          ),
          padding: EdgeInsets.fromLTRB(contentLeft, 18, 8, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _header(l10n),
              const SizedBox(height: 4),
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: _sayingLine(),
              ),
              const SizedBox(height: 12),
              Padding(
                padding: const EdgeInsets.only(right: 4),
                child: _footer(l10n),
              ),
            ],
          ),
        ),
        // The guide's nameplate, sitting on the box's top edge.
        Positioned(
          left: boxLeft + contentLeft - 8,
          top: 0,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: AppPalette.of(context).solar,
              border: Border.fromBorderSide(
                BorderSide(color: AppPalette.of(context).outline, width: 2),
              ),
              boxShadow: [_hardShadow(context, 3)],
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
              child: Text(
                l10n.tutorialGuideName,
                style: GoogleFonts.pixelifySans(
                  color: AppTheme.onAccent,
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
        ),
        // The guide stands on the box's bottom edge and rises above it,
        // bobbing while the line is being said.
        Positioned(
          left: 0,
          bottom: 0,
          child: IgnorePointer(
            child: AnimatedBuilder(
              animation: Listenable.merge([_typing, widget.entrance]),
              builder: (context, child) {
                final talking = _typing.isAnimating
                    ? -4 * math.sin(_typing.value * _line.length * 0.5).abs()
                    : 0.0;
                final entering = Curves.easeOutBack.transform(
                  widget.entrance.value,
                );
                return Opacity(
                  opacity: widget.entrance.value,
                  child: Transform.translate(
                    offset: Offset((entering - 1) * guide * 0.6, talking),
                    child: child,
                  ),
                );
              },
              child: Semantics(
                label: l10n.tutorialGuideName,
                child: Transform.scale(
                  // The sprite has wide transparent margins: grow it from its
                  // feet so the character itself reads big.
                  scale: 1.35,
                  alignment: const Alignment(0, 0.75),
                  child: Image.asset(
                    _guideSprite,
                    key: const ValueKey('tutorial-guide'),
                    width: guide,
                    height: guide,
                    // Pixel art: sharp edges at any size.
                    filterQuality: FilterQuality.none,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  /// The step's title, then where the player is and the way out.
  Widget _header(AppLocalizations l10n) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Text(
            tutorialStepTitle(l10n, widget.step),
            style: GoogleFonts.pixelifySans(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).actionStrong
                  : AppTheme.lightBlue,
              fontSize: 22,
            ),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          l10n.tutorialStepCounter(
            widget.step.index + 1,
            TutorialStep.values.length,
          ),
          key: const ValueKey('tutorial-step-counter'),
          style: GoogleFonts.spaceMono(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).onBackgroundMuted
                : _inkMuted,
            fontSize: 14,
            fontWeight: FontWeight.bold,
          ),
        ),
        IconButton(
          key: const ValueKey('tutorial-close'),
          tooltip: l10n.tutorialClose,
          color: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).onBackground
              : _ink,
          visualDensity: VisualDensity.compact,
          icon: const Icon(Icons.close),
          onPressed: widget.tutorial.close,
        ),
      ],
    );
  }

  Widget _sayingLine() {
    return GestureDetector(
      key: const ValueKey('tutorial-dialog'),
      behavior: HitTestBehavior.opaque,
      onTap: _sayItAll,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: widget.maxLineHeight),
        child: SingleChildScrollView(
          child: AnimatedBuilder(
            animation: _typing,
            builder: (context, _) {
              final said = (_line.length * _typing.value).round();
              return Semantics(
                label: _line,
                excludeSemantics: true,
                child: Text.rich(
                  key: const ValueKey('tutorial-line'),
                  TextSpan(
                    children: [
                      TextSpan(text: _line.substring(0, said)),
                      // Laid out but invisible, so the box never grows or
                      // reflows while the guide talks.
                      TextSpan(
                        text: _line.substring(said),
                        style: const TextStyle(color: Colors.transparent),
                      ),
                    ],
                  ),
                  style: GoogleFonts.spaceMono(
                    color: AppPalette.of(context).isOrbital
                        ? AppPalette.of(context).onBackground
                        : _ink,
                    fontSize: 15,
                    height: 1.45,
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  /// The dots, then Back and Next side by side under the thumb. Back's slot
  /// stays reserved on the first step so Next never moves.
  Widget _footer(AppLocalizations l10n) {
    final tutorial = widget.tutorial;
    return Row(
      children: [
        Expanded(child: _PageDots(index: widget.step.index)),
        const SizedBox(width: 8),
        SizedBox(
          width: 96,
          child: widget.step.index == 0
              ? null
              : _TutorialButton(
                  buttonKey: const ValueKey('tutorial-back'),
                  label: l10n.tutorialBack,
                  color: AppPalette.of(context).action,
                  onPressed: tutorial.back,
                ),
        ),
        const SizedBox(width: 10),
        SizedBox(
          width: 96,
          child: _TutorialButton(
            buttonKey: const ValueKey('tutorial-next'),
            label: tutorial.isLast ? l10n.tutorialFinish : l10n.tutorialNext,
            color: AppPalette.of(context).primary,
            onPressed: tutorial.next,
          ),
        ),
      ],
    );
  }
}

class _PageDots extends StatelessWidget {
  const _PageDots({required this.index});

  final int index;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    // The orbital panel is light: its own muted ink and its primary read on
    // it, the dark theme's lavender would vanish.
    final current = palette.isOrbital ? palette.primary : palette.solar;
    final other = palette.isOrbital ? palette.onBackgroundMuted : _inkMuted;
    return Align(
      alignment: Alignment.centerLeft,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          children: [
            for (var i = 0; i < TutorialStep.values.length; i++)
              AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                width: i == index ? 20 : 8,
                height: 8,
                margin: const EdgeInsets.symmetric(horizontal: 3),
                color: i == index ? current : other,
              ),
          ],
        ),
      ),
    );
  }
}

/// Same retro look as the account page's buttons: hard shadow, thick border.
class _TutorialButton extends StatelessWidget {
  const _TutorialButton({
    required this.buttonKey,
    required this.label,
    required this.color,
    required this.onPressed,
  });

  final Key buttonKey;
  final String label;
  final Color color;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(boxShadow: [_hardShadow(context, 3)]),
      child: ElevatedButton(
        key: buttonKey,
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: color,
          foregroundColor: AppPalette.of(context).onAction,
          elevation: 0,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 8),
          shape: RoundedRectangleBorder(
            side: BorderSide(color: AppPalette.of(context).outline, width: 3),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
        ),
        child: FittedBox(fit: BoxFit.scaleDown, child: Text(label)),
      ),
    );
  }
}
