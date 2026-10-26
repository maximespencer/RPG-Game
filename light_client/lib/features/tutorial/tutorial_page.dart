import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/space_background.dart';
import '../auth/auth_scope.dart';
import 'tutorial_step.dart';

/// Width / height of the tutorial screenshots (landscape tablet captures with
/// the system bars cropped out), so the highlight outlines land on the same
/// spots whatever the card's size.
const _screenshotAspectRatio = 1280 / 736;

const _guideSprite = 'assets/avatars/avatar1.webp';

// The tutorial is a cutscene over a blacked-out screen: the same dark stage
// in both themes, so the screenshot and the guide are all that stand out.
const _blackout = Color(0xEB020308);
const _ink = Color(0xFFEDEBFF);
const _inkMuted = Color(0x99EDEBFF);
const _panel = Color(0xF20D0A26);

// How long the guide takes per character of a line.
const _typingPace = Duration(milliseconds: 28);

/// The light client tutorial (SRS 3.10.1): one card per [TutorialStep], told
/// by a guide character. Every step change is saved on the account, so closing
/// it, being logged out or switching phones resumes on the same card.
class TutorialPage extends StatefulWidget {
  const TutorialPage({super.key, this.initialStep = TutorialStep.welcome});

  final TutorialStep initialStep;

  @override
  State<TutorialPage> createState() => _TutorialPageState();
}

class _TutorialPageState extends State<TutorialPage>
    with SingleTickerProviderStateMixin {
  late final PageController _controller = PageController(
    initialPage: widget.initialStep.index,
  );
  late int _index = widget.initialStep.index;

  // The guide steps in once, when the tutorial opens.
  late final AnimationController _entrance = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 500),
  );

  // The last card's button pops this page; a second tap while the route
  // animates out must not pop the page underneath too.
  bool _finishing = false;

  bool get _isLast => _index == TutorialStep.values.length - 1;

  @override
  void initState() {
    super.initState();
    // AuthScope is an inherited widget: not readable until after initState.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _save(widget.initialStep);
      if (MediaQuery.disableAnimationsOf(context)) {
        _entrance.value = 1;
      } else {
        _entrance.forward();
      }
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    _entrance.dispose();
    super.dispose();
  }

  // Fire-and-forget: a failed save is retried by the next one, and the player
  // is never moved back or interrupted for it.
  void _save(TutorialStep step, {bool completed = false}) => unawaited(
    AuthScope.of(context)
        .updateTutorialProgress(step: step.id, completed: completed),
  );

  void _onPageChanged(int index) {
    setState(() => _index = index);
    _save(TutorialStep.values[index]);
  }

  void _goTo(int index) => _controller.animateToPage(
    index,
    duration: const Duration(milliseconds: 250),
    curve: Curves.easeOut,
  );

  void _next() {
    if (!_isLast) return _goTo(_index + 1);
    if (_finishing) return;
    _finishing = true;
    _save(TutorialStep.done, completed: true);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final step = TutorialStep.values[_index];
    return Scaffold(
      backgroundColor: Colors.black,
      body: SpaceBackground(
        child: ColoredBox(
          color: _blackout,
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: LayoutBuilder(
                builder: (context, box) {
                  // Big enough to read as a character, small enough to leave
                  // the line room on a phone.
                  final guideSize = math.min(
                    (box.maxHeight * 0.5).clamp(90.0, 420.0),
                    box.maxWidth * 0.32,
                  );
                  return Column(
                    children: [
                      Row(
                        children: [
                          Text(
                            l10n.tutorialStepCounter(
                              _index + 1,
                              TutorialStep.values.length,
                            ),
                            key: const ValueKey('tutorial-step-counter'),
                            style: GoogleFonts.spaceMono(
                              color: _ink,
                              fontSize: 15,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const Spacer(),
                          IconButton(
                            key: const ValueKey('tutorial-close'),
                            tooltip: l10n.tutorialClose,
                            color: _ink,
                            icon: const Icon(Icons.close),
                            onPressed: () => Navigator.of(context).pop(),
                          ),
                        ],
                      ),
                      Expanded(
                        // Leaves the guide, who rises above the dialog box,
                        // room at the left of the screenshot.
                        child: PageView(
                          controller: _controller,
                          onPageChanged: _onPageChanged,
                          children: [
                            for (final card in TutorialStep.values)
                              Padding(
                                padding: EdgeInsets.only(
                                  left: guideSize * 0.55,
                                ),
                                child: _Screen(
                                  step: card,
                                  active: card == step,
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      _Briefing(
                        // A new card restarts the line from its first letter.
                        key: ValueKey(step),
                        step: step,
                        guideSize: guideSize,
                        maxLineHeight: box.maxHeight * 0.3,
                        entrance: _entrance,
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(child: _PageDots(index: _index)),
                          // Back and Next side by side, under the thumb. The
                          // slot stays reserved on the first card so Next
                          // never moves.
                          SizedBox(
                            width: 104,
                            child: _index == 0
                                ? null
                                : _TutorialButton(
                                    buttonKey: const ValueKey('tutorial-back'),
                                    label: l10n.tutorialBack,
                                    color: AppTheme.purple,
                                    onPressed: () => _goTo(_index - 1),
                                  ),
                          ),
                          const SizedBox(width: 12),
                          SizedBox(
                            width: 104,
                            child: _TutorialButton(
                              buttonKey: const ValueKey('tutorial-next'),
                              label: _isLast
                                  ? l10n.tutorialFinish
                                  : l10n.tutorialNext,
                              color: AppTheme.midBlue,
                              onPressed: _next,
                            ),
                          ),
                        ],
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The screenshot, lit like a monitor in a dark room: everything but what
/// the guide talks about is dimmed, and that part pulses a few times when the
/// card comes up.
class _Screen extends StatefulWidget {
  const _Screen({required this.step, required this.active});

  final TutorialStep step;
  final bool active;

  @override
  State<_Screen> createState() => _ScreenState();
}

class _ScreenState extends State<_Screen> with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2100),
    value: 1,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.active && _pulse.value == 1) _startPulse();
  }

  @override
  void didUpdateWidget(_Screen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.active && !oldWidget.active) _startPulse();
  }

  void _startPulse() {
    if (MediaQuery.disableAnimationsOf(context)) return;
    _pulse.forward(from: 0);
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final language = Localizations.localeOf(context).languageCode;
    final highlights = widget.step.highlightsFor(language);
    return Center(
      child: AspectRatio(
        aspectRatio: _screenshotAspectRatio,
        child: DecoratedBox(
          decoration: BoxDecoration(
            border: Border.all(
              color: AppTheme.lightBlue.withValues(alpha: 0.5),
              width: 2,
            ),
            boxShadow: [
              BoxShadow(
                color: AppTheme.midBlue.withValues(alpha: 0.35),
                blurRadius: 28,
              ),
            ],
          ),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final spots = [
                for (final highlight in highlights)
                  Rect.fromLTWH(
                    highlight.left * constraints.maxWidth,
                    highlight.top * constraints.maxHeight,
                    highlight.width * constraints.maxWidth,
                    highlight.height * constraints.maxHeight,
                  ).inflate(4),
              ];
              return Stack(
                fit: StackFit.expand,
                children: [
                  Image.asset(
                    widget.step.imageFor(language),
                    key: const ValueKey('tutorial-image'),
                    fit: BoxFit.fill,
                    // Keeps the card usable while a screenshot is missing.
                    errorBuilder: (_, _, _) =>
                        const ColoredBox(color: Color(0xFF10232A)),
                  ),
                  if (spots.isNotEmpty)
                    CustomPaint(painter: _SpotlightPainter(spots)),
                  for (final spot in spots)
                    AnimatedBuilder(
                      animation: _pulse,
                      builder: (context, _) {
                        // Three beats, ending fully lit.
                        final beat =
                            0.5 + 0.5 * math.cos(_pulse.value * 6 * math.pi);
                        return Positioned.fromRect(
                          rect: spot,
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              border: Border.all(
                                color: AppTheme.accent.withValues(
                                  alpha: 0.45 + 0.55 * beat,
                                ),
                                width: 3 + 2 * beat,
                              ),
                              borderRadius: BorderRadius.circular(6),
                            ),
                          ),
                        );
                      },
                    ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

/// Dims the screenshot everywhere but [spots].
class _SpotlightPainter extends CustomPainter {
  const _SpotlightPainter(this.spots);

  final List<Rect> spots;

  @override
  void paint(Canvas canvas, Size size) {
    // A union, not even-odd holes: neighbouring spots (an ice tile next to
    // an asteroid) overlap at their edges and must both stay lit.
    final lit = Path();
    for (final spot in spots) {
      lit.addRRect(RRect.fromRectAndRadius(spot, const Radius.circular(6)));
    }
    final dimmed = Path.combine(
      PathOperation.difference,
      Path()..addRect(Offset.zero & size),
      lit,
    );
    canvas.drawPath(dimmed, Paint()..color = const Color(0x8C000000));
  }

  @override
  bool shouldRepaint(_SpotlightPainter oldDelegate) =>
      !listEquals(oldDelegate.spots, spots);
}

/// The guide standing at the left of a game dialog box, saying the card's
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
            // guide standing on it) never jumps between cards.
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
    return FittedBox(
      fit: BoxFit.scaleDown,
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
