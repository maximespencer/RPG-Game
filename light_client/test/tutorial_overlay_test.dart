import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/account/account_page.dart';
import 'package:flutter_application_1/features/account/user_statistics_service.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/home/home_page.dart';
import 'package:flutter_application_1/shared/theme/app_palette.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_overlay.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_step.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_target.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  late FakeAuthService service;
  late AuthState auth;
  late UserStatisticsService statistics;

  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    final previousPlatform = SharedPreferencesAsyncPlatform.instance;
    SharedPreferencesAsyncPlatform.instance =
        InMemorySharedPreferencesAsync.empty();
    addTearDown(
      () => SharedPreferencesAsyncPlatform.instance = previousPlatform,
    );
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    // The statistics tab fails to load, which shows its retry button.
    statistics = UserStatisticsService(
      client: MockClient((_) async => http.Response('', 500)),
      accessToken: () => 'token',
    );
    addTearDown(statistics.dispose);
  });

  Finder key(String value) => find.byKey(ValueKey(value));
  final counter = key('tutorial-step-counter');
  String counterText(WidgetTester tester) => tester.widget<Text>(counter).data!;

  // The real account page (its statistics answered by a fake server); a
  // stand-in for the screens that load from the server, with a target so
  // the spotlight has something to find.
  Widget? pages(TutorialScreen screen) => switch (screen) {
    TutorialScreen.home => null,
    TutorialScreen.account => AccountPage(statisticsService: statistics),
    _ => Scaffold(
      body: Center(
        child: TutorialTarget(
          spot: TutorialSpot.creationMapCard,
          child: Text('screen-${screen.name}'),
        ),
      ),
    ),
  };

  // A first login: the tutorial opens on its own, over home.
  Future<void> openTutorial(WidgetTester tester) async {
    service.onLogin = () async => UserProfile(
      id: testProfile.id,
      username: testProfile.username,
      avatar: testProfile.avatar,
      isOnline: true,
    );
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpWidget(InvasionApp(authState: auth, tutorialPages: pages));
    await tester.pumpAndSettle();
  }

  Future<void> next(WidgetTester tester, [int times = 1]) async {
    for (var i = 0; i < times; i++) {
      await tester.tap(key('tutorial-next'));
      await tester.pumpAndSettle();
    }
  }

  test('the tour covers the menus, then the steps up to a game start', () {
    expect(TutorialStep.values.map((step) => step.id), [
      'welcome',
      'home',
      'account',
      'account-statistics',
      'account-security',
      'account-preferences',
      'account-management',
      'friends',
      'chat',
      'chat-channels',
      'chat-create-channel',
      'chat-my-channels',
      'shop',
      'create-map',
      'game-modes',
      'character',
      'waiting-room',
      'launch',
      'done',
    ]);
    // Progress saved on a step since removed resumes at the start.
    expect(TutorialStep.fromId('play-move'), isNull);
    expect(TutorialStep.fromId('create-map'), TutorialStep.createMap);
    expect(TutorialStep.fromId(null), isNull);
  });

  // One thing lit per step, so the player knows where to look; only the
  // welcome has nothing to point at.
  test('every step but the welcome points at what it talks about', () {
    expect(TutorialStep.welcome.spot, isNull);
    for (final step in TutorialStep.values.skip(1)) {
      expect(step.spot, isNotNull, reason: step.id);
    }
  });

  testWidgets('opens on the real home screen and saves the first step', (
    tester,
  ) async {
    await openTutorial(tester);

    expect(counter, findsOneWidget);
    expect(counterText(tester), endsWith('1 / 19'));
    expect(find.byType(HomePage), findsOneWidget);
    expect(service.lastTutorialStep, 'welcome');
  });

  testWidgets('lights up the one real thing the line is about', (tester) async {
    await openTutorial(tester);
    expect(key('tutorial-spot'), findsNothing);

    await next(tester);

    // The game buttons, and nothing else.
    expect(key('tutorial-spot'), findsOneWidget);
    final spot = tester.getRect(key('tutorial-spot'));
    for (final button in ['join-game-button', 'create-game-button']) {
      expect(spot.contains(tester.getCenter(key(button))), isTrue);
    }
    expect(spot.contains(tester.getCenter(key('friends-button'))), isFalse);
  });

  // Aurore orbitale: the briefing's dots, outlines and shadows follow the
  // account theme instead of keeping the dark theme's colors.
  testWidgets('the briefing follows the orbital theme', (tester) async {
    service.onLogin = () async => UserProfile(
      id: testProfile.id,
      username: testProfile.username,
      avatar: testProfile.avatar,
      isOnline: true,
      theme: 'light',
    );
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpWidget(InvasionApp(authState: auth, tutorialPages: pages));
    await tester.pumpAndSettle();
    await next(tester);

    const palette = AppPalette.light;
    final dots = tester
        .widgetList<AnimatedContainer>(
          find.descendant(
            of: find.byType(TutorialOverlay),
            matching: find.byType(AnimatedContainer),
          ),
        )
        .map((dot) => (dot.decoration as BoxDecoration?)?.color)
        .toList();
    expect(dots, hasLength(TutorialStep.values.length));
    expect(
      dots.where((color) => color == palette.onBackgroundMuted).length,
      TutorialStep.values.length - 1,
    );

    for (final button in ['tutorial-back', 'tutorial-next']) {
      final style = tester.widget<ElevatedButton>(key(button)).style!;
      final shape = style.shape!.resolve({})! as RoundedRectangleBorder;
      expect(shape.side.color, palette.outline, reason: button);
    }

    final shadows = tester
        .widgetList<DecoratedBox>(
          find.descendant(
            of: find.byType(TutorialOverlay),
            matching: find.byType(DecoratedBox),
          ),
        )
        .map((box) => box.decoration)
        .whereType<BoxDecoration>()
        .expand((box) => box.boxShadow ?? const <BoxShadow>[])
        .map((shadow) => shadow.color);
    expect(shadows, isNotEmpty);
    expect(shadows, everyElement(palette.shadow));
  });

  // The guide's sprite rises above the dialog box: the counter and the
  // close button must stay clear of it.
  testWidgets('the guide never covers the step counter or close button', (
    tester,
  ) async {
    await openTutorial(tester);

    for (var i = 0; i < TutorialStep.values.length; i++) {
      final guide = tester.getRect(key('tutorial-guide'));
      for (final control in ['tutorial-step-counter', 'tutorial-close']) {
        final rect = tester.getRect(key(control));
        expect(rect.overlaps(guide), isFalse, reason: '$control, step $i');
      }
      if (i < TutorialStep.values.length - 1) await next(tester);
    }
  });

  testWidgets('taps on the app wait until the tutorial is closed', (
    tester,
  ) async {
    await openTutorial(tester);
    await next(tester);

    await tester.tap(key('friends-button'), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(counterText(tester), endsWith('2 / 19'));
    expect(find.text('screen-friends'), findsNothing);
  });

  testWidgets('next opens the step\'s own screen and saves it', (tester) async {
    await openTutorial(tester);

    await next(tester, 2);

    expect(find.byType(AccountPage), findsOneWidget);
    expect(key('account-username-field'), findsOneWidget);
    expect(service.lastTutorialStep, 'account');
    expect(key('tutorial-spot'), findsWidgets);

    await next(tester, 5);
    expect(find.byType(AccountPage), findsNothing);
    expect(find.text('screen-friends'), findsOneWidget);
    expect(service.lastTutorialStep, 'friends');
  });

  // One account page for all its steps: each one opens its tab and lights
  // up that tab's button.
  testWidgets('the account steps walk through every tab', (tester) async {
    await openTutorial(tester);
    await next(tester, 2);

    for (final (step, tab, content) in const [
      ('account', 'profile', 'account-username-field'),
      ('account-statistics', 'statistics', 'statistics-retry'),
      ('account-security', 'security', 'account-new-password-field'),
      ('account-preferences', 'preferences', 'theme-option-dark'),
      ('account-management', 'account', 'account-logout-button'),
    ]) {
      expect(service.lastTutorialStep, step);
      expect(find.byType(AccountPage), findsOneWidget, reason: step);
      expect(key(content), findsOneWidget, reason: step);
      final spot = tester.getRect(key('tutorial-spot'));
      final button = tester.getRect(key('account-tab-$tab'));
      expect(spot.contains(button.center), isTrue, reason: step);
      expect(spot.height, lessThan(button.height * 2), reason: step);
      await next(tester);
    }
  });

  testWidgets('the chat step slides the chat open, and closes it after', (
    tester,
  ) async {
    await openTutorial(tester);
    final closed = tester.getRect(key('chat-toggle'));

    await next(tester, 8);
    expect(service.lastTutorialStep, 'chat');
    expect(tester.getRect(key('chat-toggle')).left, lessThan(closed.left));

    await next(tester, 4);
    expect(tester.getRect(key('chat-toggle')).left, closed.left);
  });

  testWidgets('the channel steps show what they talk about', (tester) async {
    await openTutorial(tester);
    final closed = tester.getRect(key('chat-toggle'));
    Rect spot() => tester.getRect(key('tutorial-spot'));
    void expectLit(Finder finder) =>
        expect(spot().contains(tester.getCenter(finder)), isTrue);

    // Joining: an example channel with its +, for a player who has none.
    await next(tester, 9);
    expect(service.lastTutorialStep, 'chat-channels');
    expect(tester.getRect(key('chat-toggle')).left, lessThan(closed.left));
    expectLit(find.text('Tactiques'));
    expectLit(find.byTooltip('Rejoindre le canal').first);
    expect(find.text('MES CANAUX'), findsNothing);

    // Creating: the form; the joined channel is now one of the player's.
    await next(tester);
    expect(service.lastTutorialStep, 'chat-create-channel');
    expect(find.text('MES CANAUX'), findsOneWidget);
    expectLit(key('chat-create-channel-form'));

    // My channels: leaving and deleting, with the buttons in sight.
    await next(tester);
    expect(service.lastTutorialStep, 'chat-my-channels');
    expectLit(find.text('MES CANAUX'));
    expectLit(find.text('Équipage'));
    expectLit(find.byTooltip('Quitter le canal').first);
    expectLit(find.byTooltip('Supprimer le canal'));

    // The examples are gone with the chat steps.
    await next(tester);
    expect(find.text('Tactiques', skipOffstage: false), findsNothing);
  });

  testWidgets('back returns to the previous step and its screen', (
    tester,
  ) async {
    await openTutorial(tester);
    expect(key('tutorial-back'), findsNothing);
    await next(tester, 2);

    await tester.tap(key('tutorial-back'));
    await tester.pumpAndSettle();

    expect(counterText(tester), endsWith('2 / 19'));
    expect(find.byType(AccountPage), findsNothing);
    expect(service.lastTutorialStep, 'home');
  });

  testWidgets('the system back button walks the tutorial back', (tester) async {
    await openTutorial(tester);
    await next(tester, 7);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    // Back on the account's last tab.
    expect(counterText(tester), endsWith('7 / 19'));
    expect(find.byType(AccountPage), findsOneWidget);
    expect(key('account-logout-button'), findsOneWidget);
  });

  testWidgets('close lands on home from any step and keeps the step', (
    tester,
  ) async {
    await openTutorial(tester);
    await next(tester, 2);

    await tester.tap(key('tutorial-close'));
    await tester.pumpAndSettle();

    expect(counter, findsNothing);
    expect(find.byType(AccountPage), findsNothing);
    expect(find.byType(HomePage), findsOneWidget);
    expect(auth.user?.tutorialStep, 'account');
    expect(auth.user?.tutorialCompleted, isFalse);

    // The app answers taps again.
    await tester.tap(key('account-profile-link'));
    await tester.pumpAndSettle();
    expect(find.byType(AccountPage), findsOneWidget);
  });

  testWidgets('the last step shows Restart, then finishes on home', (
    tester,
  ) async {
    await openTutorial(tester);
    await next(tester, TutorialStep.values.length - 1);
    expect(counterText(tester), endsWith('19 / 19'));
    expect(key('tutorial-restart'), findsOneWidget);

    await next(tester);

    expect(service.lastTutorialStep, 'done');
    expect(service.lastTutorialCompleted, isTrue);
    expect(auth.user?.tutorialCompleted, isTrue);
    expect(counter, findsNothing);
    expect(find.byType(AccountPage), findsNothing);
  });

  testWidgets('restart from the preferences starts over on home', (
    tester,
  ) async {
    await openTutorial(tester);
    await next(tester, TutorialStep.values.length - 1);
    await next(tester);
    await tester.tap(key('settings-button'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(key('tutorial-restart'));
    await tester.pumpAndSettle();

    await tester.tap(key('tutorial-restart'));
    await tester.pumpAndSettle();

    expect(counterText(tester), endsWith('1 / 19'));
    expect(find.byType(AccountPage), findsNothing);
    expect(service.lastTutorialCompleted, isFalse);
  });

  testWidgets('a failed save keeps the player on their step, silently', (
    tester,
  ) async {
    service.onUpdateTutorialProgress = (_, _) async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    await openTutorial(tester);

    await next(tester);

    expect(counterText(tester), endsWith('2 / 19'));
    expect(find.byType(SnackBar), findsNothing);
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
    await openTutorial(tester);
    await tester.tap(key('tutorial-next'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    final said = shownLine(tester);
    await tester.tap(key('tutorial-dialog'));
    await tester.pump();

    expect(said, isNotEmpty);
    expect(shownLine(tester).length, greaterThan(said.length));
    await tester.pumpAndSettle();
  });

  for (final size in const [Size(360, 640), Size(640, 360), Size(1280, 800)]) {
    testWidgets('every step fits a ${size.width}x${size.height} screen', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await openTutorial(tester);

      for (var i = 1; i < TutorialStep.values.length; i++) {
        await next(tester);
        expect(tester.takeException(), isNull, reason: 'step ${i + 1}');
      }
    });
  }
}
