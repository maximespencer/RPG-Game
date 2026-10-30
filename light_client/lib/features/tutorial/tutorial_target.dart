import 'package:flutter/widgets.dart';

import 'tutorial_step.dart';

/// Marks [child] as what the tutorial guide means by [spot], so the overlay
/// can light it up on the real screen. Costs nothing while the tutorial is
/// closed.
class TutorialTarget extends StatefulWidget {
  const TutorialTarget({required this.spot, required this.child, super.key});

  final TutorialSpot spot;
  final Widget child;

  // In mount order: on a list of map cards, the first card wins.
  static final List<_TutorialTargetState> _mounted = [];

  /// The context of the [spot] on the screen in front, or null while it is
  /// not there (still loading, an empty list). Pages buried under the current
  /// route keep their targets mounted, so those are skipped.
  static BuildContext? find(TutorialSpot spot) {
    for (final target in _mounted) {
      if (target.widget.spot != spot) continue;
      if (target._route case final route? when !route.isCurrent) continue;
      final box = target.context.findRenderObject();
      if (box is! RenderBox || !box.attached || !box.hasSize) continue;
      return target.context;
    }
    return null;
  }

  @override
  State<TutorialTarget> createState() => _TutorialTargetState();
}

class _TutorialTargetState extends State<TutorialTarget> {
  // Null outside the navigator (the chat drawer floats above every route).
  ModalRoute<Object?>? _route;

  @override
  void initState() {
    super.initState();
    TutorialTarget._mounted.add(this);
  }

  @override
  void dispose() {
    TutorialTarget._mounted.remove(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _route = ModalRoute.of(context);
    return widget.child;
  }
}
