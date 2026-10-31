import 'dart:async';

import 'package:flutter/material.dart';

import '../account/account_page.dart';
import '../auth/auth_state.dart';
import '../boutique/boutique_page.dart';
import '../creation/creation_page.dart';
import '../friends/friends_page.dart';
import 'tutorial_demo_pages.dart';
import 'tutorial_step.dart';

/// The page each screen pushes over home; null stays on home.
typedef TutorialPageBuilder = Widget? Function(TutorialScreen screen);

Widget? defaultTutorialPage(TutorialScreen screen) => switch (screen) {
  TutorialScreen.home => null,
  TutorialScreen.account => const AccountPage(),
  TutorialScreen.friends => const FriendsPage(),
  TutorialScreen.boutique => const BoutiquePage(),
  TutorialScreen.creation => const CreationPage(),
  TutorialScreen.character => tutorialCharacterForm(),
  TutorialScreen.waitingRoom => const TutorialWaitingRoom(),
};

/// Runs the light client tutorial (SRS 3.10.1) over the real app: each step
/// opens its screen and the overlay lights up what the guide talks about.
/// Every step change is saved on the account, so closing it, being logged out
/// or switching phones resumes on the same step.
class TutorialController extends ChangeNotifier {
  TutorialController({
    required AuthState auth,
    required NavigatorState? Function() navigator,
    TutorialPageBuilder pageFor = defaultTutorialPage,
  }) : _auth = auth,
       _navigator = navigator,
       _pageFor = pageFor {
    _auth.addListener(_dropOnLogout);
  }

  final AuthState _auth;
  final NavigatorState? Function() _navigator;
  final TutorialPageBuilder _pageFor;

  TutorialStep? _step;

  /// The step on screen; null while the tutorial is closed.
  TutorialStep? get step => _step;

  bool get isLast => _step == TutorialStep.values.last;

  @override
  void dispose() {
    _auth.removeListener(_dropOnLogout);
    super.dispose();
  }

  void start([TutorialStep from = TutorialStep.welcome]) {
    _step = null;
    _go(from);
  }

  /// On the last step, finishes: marks it completed and closes.
  void next() {
    final step = _step;
    if (step == null) return;
    if (!isLast) return _go(TutorialStep.values[step.index + 1]);
    _save(step, completed: true);
    close();
  }

  void back() {
    final step = _step;
    if (step == null || step.index == 0) return;
    _go(TutorialStep.values[step.index - 1]);
  }

  /// Leaves the player on home. The step stays saved, to resume from the
  /// account's preferences.
  void close() {
    if (_step == null) return;
    _step = null;
    _navigator()?.popUntil((route) => route.isFirst);
    notifyListeners();
  }

  void _go(TutorialStep step) {
    final previous = _step;
    _step = step;
    _save(step);
    if (previous?.screen != step.screen) _show(step.screen);
    notifyListeners();
  }

  void _show(TutorialScreen screen) {
    final navigator = _navigator();
    if (navigator == null) return;
    navigator.popUntil((route) => route.isFirst);
    final page = _pageFor(screen);
    if (page == null) return;
    navigator.push(
      MaterialPageRoute<void>(
        // The system back button walks the tutorial back instead of leaving
        // the screen under the guide's feet. The tutorial pops these pages
        // itself, which this does not block.
        builder: (_) => PopScope(
          canPop: false,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) back();
          },
          child: page,
        ),
      ),
    );
  }

  // Fire-and-forget: a failed save is retried by the next one, and the player
  // is never moved back or interrupted for it.
  void _save(TutorialStep step, {bool completed = false}) => unawaited(
    _auth.updateTutorialProgress(step: step.id, completed: completed),
  );

  // The app drops every route on logout; the saved step is kept as is.
  void _dropOnLogout() {
    if (_auth.isAuthenticated || _step == null) return;
    _step = null;
    notifyListeners();
  }
}

/// Hands the [TutorialController] to the app's pages, the chat drawer and the
/// overlay.
class TutorialScope extends InheritedNotifier<TutorialController> {
  const TutorialScope({
    required TutorialController controller,
    required super.child,
    super.key,
  }) : super(notifier: controller);

  /// Rebuilds the caller on every step change. Null outside the app (pages
  /// pumped alone in tests).
  static TutorialController? maybeOf(BuildContext context) => context
      .dependOnInheritedWidgetOfExactType<TutorialScope>()
      ?.notifier;

  /// For callbacks: no rebuild on step changes.
  static TutorialController? read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<TutorialScope>()?.notifier;
}
