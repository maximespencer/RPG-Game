import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/home/home_page.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_step.dart';
import 'package:flutter_application_1/main.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  late FakeAuthService service;
  late AuthState auth;
  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
  });

  Finder key(String value) => find.byKey(ValueKey(value));
  Finder tutorial() => key('tutorial-step-counter');

  Future<void> loginAs(
    WidgetTester tester, {
    String? tutorialStep,
    bool tutorialCompleted = false,
  }) async {
    service.onLogin = () async => UserProfile(
      id: testProfile.id,
      username: testProfile.username,
      avatar: testProfile.avatar,
      isOnline: true,
      tutorialStep: tutorialStep,
      tutorialCompleted: tutorialCompleted,
    );
    await auth.login(identifier: 'testName', password: 'password');
    // Stand-ins: the real pages behind the tour reach the network.
    await tester.pumpWidget(
      InvasionApp(
        authState: auth,
        tutorialPages: (screen) => screen == TutorialScreen.home
            ? null
            : Scaffold(body: Text('screen-${screen.name}')),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a first login opens the tutorial over home', (tester) async {
    await loginAs(tester);

    expect(tutorial(), findsOneWidget);
    expect(find.byType(HomePage), findsOneWidget);
    expect(service.lastTutorialStep, 'welcome');
  });

  testWidgets('closing it lands on home', (tester) async {
    await loginAs(tester);

    await tester.tap(key('tutorial-close'));
    await tester.pumpAndSettle();

    expect(tutorial(), findsNothing);
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('an account that already started it goes straight home', (
    tester,
  ) async {
    await loginAs(tester, tutorialStep: 'shop');

    expect(tutorial(), findsNothing);
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('an account that finished it goes straight home', (tester) async {
    await loginAs(tester, tutorialStep: 'done', tutorialCompleted: true);

    expect(tutorial(), findsNothing);
  });

  testWidgets('a revoked session drops the tutorial and keeps the saved step', (
    tester,
  ) async {
    await loginAs(tester);
    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();
    await tester.tap(key('tutorial-next'));
    await tester.pumpAndSettle();
    expect(service.lastTutorialStep, 'account');
    expect(find.text('screen-account'), findsOneWidget);
    final saves = service.updateTutorialProgressCalls;

    service.events.add(null);
    await tester.pumpAndSettle();

    expect(tutorial(), findsNothing);
    expect(find.byType(HomePage), findsNothing);
    expect(service.lastTutorialStep, 'account');
    expect(service.updateTutorialProgressCalls, saves);
  });
}
