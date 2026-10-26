import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_page.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_step.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  late FakeAuthService service;
  late AuthState auth;

  setUp(() async {
    service = FakeAuthService();
    auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    await auth.login(identifier: 'testName', password: 'password');
  });

  Finder key(String value) => find.byKey(ValueKey(value));

  // A stand-in for HomePage: the tutorial is always pushed over another page,
  // and closing it must land back there.
  Future<void> openTutorial(
    WidgetTester tester, {
    TutorialStep initialStep = TutorialStep.welcome,
    Locale locale = const Locale('en'),
    ThemeData? theme,
  }) async {
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
          theme: theme ?? AppTheme.dark(),
          locale: locale,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Builder(
            builder: (context) => Scaffold(
              body: ElevatedButton(
                key: const ValueKey('open-tutorial'),
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => TutorialPage(initialStep: initialStep),
                  ),
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(key('open-tutorial'));
    await tester.pumpAndSettle();
  }

  test('fromId finds steps by id and falls back to null for unknown ids', () {
    expect(TutorialStep.fromId('mode-ctf'), TutorialStep.modeCtf);
    expect(TutorialStep.fromId('sanctuary'), isNull);
    expect(TutorialStep.fromId(null), isNull);
    expect(TutorialStep.values, hasLength(15));
  });

  // Whatever a card's line names, its screenshot outlines; only the welcome
  // has nothing to point at.
  test('every step but the welcome points at what it talks about', () {
    for (final language in ['en', 'fr']) {
      expect(TutorialStep.welcome.highlightsFor(language), isEmpty);
      for (final step in TutorialStep.values.skip(1)) {
        final highlights = step.highlightsFor(language);
        expect(highlights, isNotEmpty, reason: '${step.id} ($language)');
        for (final highlight in highlights) {
          expect(
            const Rect.fromLTRB(0, 0, 1, 1).intersect(highlight),
            highlight,
            reason: '${step.id} ($language) stays inside its image',
          );
        }
      }
    }
    // The home card names four places: the game buttons, friends, the
    // Boutique and the account.
    expect(TutorialStep.home.highlightsFor('en'), hasLength(4));
    // The last card says where to replay it: the Preferences tab, then Restart.
    expect(TutorialStep.done.highlightsFor('en'), hasLength(2));
  });

  // French labels run longer ("Abandonner la partie"), so a few outlines are
  // measured on the French screenshots instead; the same things are named.
  test('French outlines fit the French screenshots', () {
    for (final step in TutorialStep.values) {
      expect(
        step.highlightsFor('fr'),
        hasLength(step.highlightsFor('en').length),
        reason: step.id,
      );
    }
    final abandonEn = TutorialStep.playTurn.highlightsFor('en').last;
    final abandonFr = TutorialStep.playTurn.highlightsFor('fr').last;
    expect(abandonFr.width, greaterThan(abandonEn.width));
  });

  testWidgets('every step has its screenshot bundled in both languages', (
    tester,
  ) async {
    for (final language in ['en', 'fr']) {
      for (final step in TutorialStep.values) {
        final path = step.imageFor(language);
        final data = await tester.runAsync(() => rootBundle.load(path));
        expect(data!.lengthInBytes, greaterThan(0), reason: path);
      }
    }
  });

  testWidgets('a French player sees the French screenshots', (tester) async {
    await openTutorial(tester, locale: const Locale('fr'));

    final image = tester.widget<Image>(key('tutorial-image'));
    expect(
      (image.image as AssetImage).assetName,
      'assets/tutorial/fr/welcome.png',
    );
  });

  testWidgets('opens on the given step and saves it right away', (
    tester,
  ) async {
    await openTutorial(tester, initialStep: TutorialStep.shop);

    expect(find.text('Step 6 / 15'), findsOneWidget);
    expect(service.lastTutorialStep, 'shop');
    expect(service.lastTutorialCompleted, isFalse);
  });

  testWidgets('next advances and saves the new step', (tester) async {
    await openTutorial(tester, initialStep: TutorialStep.shop);

    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();

    expect(find.text('Step 7 / 15'), findsOneWidget);
    expect(service.lastTutorialStep, 'mode-classic');
  });

  testWidgets('swiping left advances like next', (tester) async {
    await openTutorial(tester, initialStep: TutorialStep.shop);

    await tester.fling(find.byType(PageView), const Offset(-400, 0), 1000);
    await tester.pumpAndSettle();

    expect(find.text('Step 7 / 15'), findsOneWidget);
    expect(service.lastTutorialStep, 'mode-classic');
  });

  testWidgets('back returns to the previous step and is hidden on step 1', (
    tester,
  ) async {
    await openTutorial(tester);
    expect(key('tutorial-back'), findsNothing);

    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();
    await tester.tap(key('tutorial-back'));
    await tester.pumpAndSettle();

    expect(find.text('Step 1 / 15'), findsOneWidget);
    expect(service.lastTutorialStep, 'welcome');
  });

  testWidgets('close pops from any step and keeps the step saved', (
    tester,
  ) async {
    await openTutorial(tester, initialStep: TutorialStep.chat);

    await tester.tap(key('tutorial-close'));
    await tester.pumpAndSettle();

    expect(find.byType(TutorialPage), findsNothing);
    expect(key('open-tutorial'), findsOneWidget);
    expect(auth.user?.tutorialStep, 'chat');
    expect(auth.user?.tutorialCompleted, isFalse);
  });

  testWidgets('the last step finishes: marks completed and closes', (
    tester,
  ) async {
    await openTutorial(tester, initialStep: TutorialStep.done);
    expect(find.text("Let's play!"), findsOneWidget);

    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();

    expect(service.lastTutorialStep, 'done');
    expect(service.lastTutorialCompleted, isTrue);
    expect(auth.user?.tutorialCompleted, isTrue);
    expect(find.byType(TutorialPage), findsNothing);
  });

  testWidgets('finishing twice pops only once', (tester) async {
    await openTutorial(tester, initialStep: TutorialStep.done);

    await tester.tap(key('tutorial-next'));
    await tester.tap(key('tutorial-next'), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(key('open-tutorial'), findsOneWidget);
  });

  testWidgets('a failed save keeps the player on their step, silently', (
    tester,
  ) async {
    service.onUpdateTutorialProgress = (_, _) async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    await openTutorial(tester);

    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();

    expect(find.text('Step 2 / 15'), findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
    expect(find.byType(Dialog), findsNothing);
  });

  testWidgets('fits a 360x640 screen in French', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await openTutorial(tester, locale: const Locale('fr'));

    for (var i = 1; i < TutorialStep.values.length; i++) {
      await tester.tap(key('tutorial-next'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: 'step ${i + 1}');
    }
    expect(find.text('Étape 15 / 15'), findsOneWidget);
  });

  // The line keeps its full layout while typing: what is not said yet is
  // drawn transparent, in the span after the first one.
  String shownLine(WidgetTester tester) =>
      (tester.widget<Text>(key('tutorial-line')).textSpan! as TextSpan)
          .children!
          .first
          .toPlainText();

  testWidgets('the guide types the line out, and a tap shows it all', (
    tester,
  ) async {
    await openTutorial(tester, initialStep: TutorialStep.shop);
    await tester.tap(key('tutorial-next'));
    // Let the page slide in, then the guide say a few letters.
    for (
      var i = 0;
      i < 30 && find.text('Step 7 / 15').evaluate().isEmpty;
      i++
    ) {
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.pump(const Duration(milliseconds: 500));

    const line =
        "In Classic, it's every player for themselves: the first to win 3 "
        'combats wins the game. In a combat, pick Offensive or Defensive each '
        'round.';
    expect(shownLine(tester), isNot(line));
    expect(shownLine(tester), isNotEmpty);

    await tester.tap(key('tutorial-dialog'));
    await tester.pump();
    expect(shownLine(tester), line);
    await tester.pumpAndSettle();
  });

  testWidgets('with reduced motion the whole line shows at once', (
    tester,
  ) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await openTutorial(tester);
    await tester.tap(key('tutorial-next'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    expect(shownLine(tester), startsWith('This is your base.'));
    expect(shownLine(tester), endsWith('are up top.'));
  });

  // A cutscene over a blacked-out screen: it reads the same in both themes.
  testWidgets('stays a dark cutscene in the light theme', (tester) async {
    await openTutorial(tester, theme: AppTheme.light());

    final counter = tester.widget<Text>(key('tutorial-step-counter'));
    expect(counter.style!.color!.computeLuminance(), greaterThan(0.7));
  });

  testWidgets('the guide stands tall, not as a profile picture', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1280, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await openTutorial(tester);

    expect(
      tester.getSize(key('tutorial-guide')).height,
      greaterThan(800 * 0.3),
    );
  });

  testWidgets('fits a 640x360 landscape phone in French', (tester) async {
    tester.view.physicalSize = const Size(640, 360);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await openTutorial(tester, locale: const Locale('fr'));

    for (var i = 1; i < TutorialStep.values.length; i++) {
      await tester.tap(key('tutorial-next'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: 'step ${i + 1}');
    }
  });

  testWidgets('Back sits right beside Next', (tester) async {
    tester.view.physicalSize = const Size(1280, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await openTutorial(tester, initialStep: TutorialStep.shop);

    final back = tester.getRect(key('tutorial-back'));
    final next = tester.getRect(key('tutorial-next'));
    expect(next.left - back.right, inInclusiveRange(0, 24));
    expect(back.center.dy, next.center.dy);
  });

  // The box is the guide's stage: a short line must not shrink it (and drag
  // the guide along).
  testWidgets('the dialog box keeps its size from card to card', (
    tester,
  ) async {
    // Wide enough that neither line wraps, as on a tablet with a narrow font.
    tester.view.physicalSize = const Size(4000, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await openTutorial(tester, initialStep: TutorialStep.shop);
    final short = tester.getRect(key('tutorial-dialog'));

    await tester.tap(key('tutorial-back'));
    await tester.pumpAndSettle();
    final long = tester.getRect(key('tutorial-dialog'));

    expect(short.left, long.left);
    expect(short.right, long.right);
  });
}
