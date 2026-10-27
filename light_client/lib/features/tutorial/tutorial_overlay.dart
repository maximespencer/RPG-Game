import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';
import 'tutorial_controller.dart';
import 'tutorial_step.dart';
import 'tutorial_target.dart';

const _guideSprite = 'assets/avatars/avatar1.webp';

// The guide's box looks the same in both themes: a game dialog over the
// dimmed screen, so it never blends into the page behind it.
const _ink = Color(0xFFEDEBFF);
const _inkMuted = Color(0x99EDEBFF);
const _panel = Color(0xF20D0A26);
const _dim = Color(0xA6000000);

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
  List<Rect> _spots = const [];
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
    _spots = const [];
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

  // Follows the spots after every frame the app draws anyway (a page sliding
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
    final spots = <Rect>[];
    for (final spot in step.spots) {
      final target = TutorialTarget.find(spot);
      if (target == null) continue;
      if (!_scrolled && spot == step.spots.first) {
        _scrolled = true;
        Scrollable.ensureVisible(
          target,
          alignment: 0.5,
          duration: const Duration(milliseconds: 300),
        );
      }
      final box = target.findRenderObject()! as RenderBox;
      final topLeft = overlay.globalToLocal(box.localToGlobal(Offset.zero));
      spots.add((topLeft & box.size).inflate(4));
    }
    if (!listEquals(spots, _spots)) setState(() => _spots = spots);
  }

  @override
  Widget build(BuildContext context) {
    final step = _step;
    if (step == null) return const SizedBox.shrink();
    final tutorial = TutorialScope.maybeOf(context)!;
    return LayoutBuilder(
      builder: (context, box) {
        // Big enough to read as a character, small enough to leave the
        // screen in view.
        final guideSize = math.min(
          (box.maxHeight * 0.3).clamp(80.0, 220.0),
          box.maxWidth * 0.24,
        );
        final atTop = _briefingGoesOnTop(box.biggest, guideSize);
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
                child: CustomPaint(painter: _SpotlightPainter(_spots)),
              ),
              for (final spot in _spots)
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
                              color: AppTheme.accent.withValues(
                                alpha: 0.45 + 0.55 * beat,
                              ),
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
                      child: _GuidePanel(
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
    final band = math.min(size.height * 0.45, guideSize + 140);
    double hidden(Rect area) => _spots.fold<double>(0, (sum, spot) {
      final overlap = spot.intersect(area);
      return overlap.isEmpty ? sum : sum + overlap.width * overlap.height;
    });
    final top = hidden(Rect.fromLTWH(0, 0, size.width, band));
    final bottom = hidden(
      Rect.fromLTWH(0, size.height - band, size.width, band),
    );
    return bottom > top;
  }
}

/// Dims the screen everywhere but [spots].
class _SpotlightPainter extends CustomPainter {
  const _SpotlightPainter(this.spots);

  final List<Rect> spots;

  @override
  void paint(Canvas canvas, Size size) {
    // A union, not even-odd holes: neighbouring spots (two tabs side by
    // side) overlap at their edges and must both stay lit.
    final lit = Path();
    for (final spot in spots) {
      lit.addRRect(RRect.fromRectAndRadius(spot, const Radius.circular(6)));
    }
    final dimmed = Path.combine(
      PathOperation.difference,
      Path()..addRect(Offset.zero & size),
      lit,
    );
    canvas.drawPath(dimmed, Paint()..color = _dim);
  }

  @override
  bool shouldRepaint(_SpotlightPainter oldDelegate) =>
      !listEquals(oldDelegate.spots, spots);
}

/// The step counter and close button, the guide's dialog box, then the
/// dots and Back / Next.
class _GuidePanel extends StatelessWidget {
  const _GuidePanel({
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
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            DecoratedBox(
              decoration: const BoxDecoration(color: _panel),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                child: Text(
                  l10n.tutorialStepCounter(
                    step.index + 1,
                    TutorialStep.values.length,
                  ),
                  key: const ValueKey('tutorial-step-counter'),
                  style: GoogleFonts.spaceMono(
                    color: _ink,
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
            const Spacer(),
            DecoratedBox(
              decoration: const BoxDecoration(
                color: _panel,
                shape: BoxShape.circle,
              ),
              child: IconButton(
                key: const ValueKey('tutorial-close'),
                tooltip: l10n.tutorialClose,
                color: _ink,
                icon: const Icon(Icons.close),
                onPressed: tutorial.close,
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        _Briefing(
          // A new step restarts the line from its first letter.
          key: ValueKey(step),
          step: step,
          guideSize: guideSize,
          maxLineHeight: maxLineHeight,
          entrance: entrance,
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(child: _PageDots(index: step.index)),
            // Back and Next side by side, under the thumb. The slot stays
            // reserved on the first step so Next never moves.
            SizedBox(
              width: 104,
              child: step.index == 0
                  ? null
                  : _TutorialButton(
                      buttonKey: const ValueKey('tutorial-back'),
                      label: l10n.tutorialBack,
                      color: AppTheme.purple,
                      onPressed: tutorial.back,
                    ),
            ),
            const SizedBox(width: 12),
            SizedBox(
              width: 104,
              child: _TutorialButton(
                buttonKey: const ValueKey('tutorial-next'),
                label: tutorial.isLast
                    ? l10n.tutorialFinish
                    : l10n.tutorialNext,
                color: AppTheme.midBlue,
                onPressed: tutorial.next,
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// The guide standing at the left of a game dialog box, saying the step's
/// line one letter at a time. A tap on the box says it all at once.
class _Briefing extends StatefulWidget {
  const _Briefing({
    super.key,
    required this.step,
    required this.guideSize,
    required this.maxLineHeight,
    required this.entrance,
  });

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
    return Stack(
      clipBehavior: Clip.none,
      children: [
        GestureDetector(
          key: const ValueKey('tutorial-dialog'),
          behavior: HitTestBehavior.opaque,
          onTap: _sayItAll,
          child: Container(
            // Full width whatever the line's length, so the box (and the
            // guide standing on it) never jumps between steps.
            width: double.infinity,
            constraints: BoxConstraints(minHeight: guide * 0.45),
            margin: EdgeInsets.only(left: guide * 0.62, top: 14),
            decoration: const BoxDecoration(
              color: _panel,
              border: Border.fromBorderSide(
                BorderSide(color: AppTheme.midBlue, width: 3),
              ),
              boxShadow: [BoxShadow(color: Colors.black, offset: Offset(4, 4))],
            ),
            padding: EdgeInsets.fromLTRB(guide * 0.3 + 12, 22, 16, 12),
            child: ConstrainedBox(
              constraints: BoxConstraints(maxHeight: widget.maxLineHeight),
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tutorialStepTitle(l10n, widget.step),
                      style: GoogleFonts.pixelifySans(
                        color: AppTheme.lightBlue,
                        fontSize: 22,
                      ),
                    ),
                    const SizedBox(height: 6),
                    AnimatedBuilder(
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
                                // Laid out but invisible, so the box never
                                // grows or reflows while the guide talks.
                                TextSpan(
                                  text: _line.substring(said),
                                  style: const TextStyle(
                                    color: Colors.transparent,
                                  ),
                                ),
                              ],
                            ),
                            style: GoogleFonts.spaceMono(
                              color: _ink,
                              fontSize: 15,
                              height: 1.45,
                            ),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        // The guide's nameplate, sitting on the box's top edge.
        Positioned(
          left: guide * 0.62 + guide * 0.3 + 4,
          top: 0,
          child: DecoratedBox(
            decoration: const BoxDecoration(
              color: AppTheme.accent,
              border: Border.fromBorderSide(
                BorderSide(color: Colors.black, width: 2),
              ),
              boxShadow: [BoxShadow(color: Colors.black, offset: Offset(3, 3))],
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
        // Shown once the line is fully said, like a game's "continue" cue.
        Positioned(
          right: 12,
          bottom: 6,
          child: AnimatedBuilder(
            animation: _typing,
            builder: (context, _) => Text(
              _typing.isAnimating ? '' : '▼',
              style: const TextStyle(color: AppTheme.accent, fontSize: 12),
            ),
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
    return Align(
      alignment: Alignment.centerLeft,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: DecoratedBox(
          decoration: const BoxDecoration(color: _panel),
          child: Padding(
            padding: const EdgeInsets.all(6),
            child: Row(
              children: [
                for (var i = 0; i < TutorialStep.values.length; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    width: i == index ? 20 : 8,
                    height: 8,
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    color: i == index ? AppTheme.accent : _inkMuted,
                  ),
              ],
            ),
          ),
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
      decoration: const BoxDecoration(
        boxShadow: [BoxShadow(color: Colors.black, offset: Offset(3, 3))],
      ),
      child: ElevatedButton(
        key: buttonKey,
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: color,
          foregroundColor: Colors.white,
          elevation: 0,
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 8),
          shape: const RoundedRectangleBorder(
            side: BorderSide(color: Colors.black, width: 3),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
        ),
        child: FittedBox(fit: BoxFit.scaleDown, child: Text(label)),
      ),
    );
  }
}
