import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/main.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
  });

  /// Closes the auth outcome modal (logout, error) the entry page shows.
  Future<void> dismissAlert(WidgetTester tester) async {
    await tester.pumpAndSettle();
    expect(find.text('OK'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
  }

  Future<void> start(WidgetTester tester, {bool connected = false}) async {
    if (connected) {
      await auth.login(identifier: 'testName', password: 'password');
    }
    await tester.pumpWidget(InvasionApp(authState: auth));
  }

  testWidgets('signed-out startup exposes login and no game actions', (
    tester,
  ) async {
    await start(tester);
    expect(find.text('INVASION'), findsOneWidget);
    expect(find.text('SE CONNECTER'), findsOneWidget);
    expect(find.text('Créer une partie'), findsNothing);
    expect(find.text('Joindre une partie'), findsNothing);
    expect(find.text('Hubert Khouzam'), findsOneWidget);
    expect(find.text('Maxime Spencer'), findsOneWidget);
    expect(find.text('André LePatient Boumkwo Masse'), findsOneWidget);
    expect(find.text('Elias Dawiss'), findsOneWidget);
    expect(find.text('Amen Allah Ben Cheikh'), findsOneWidget);
    expect(find.text('Victor Popovic'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.text('SE CONNECTER'), findsOneWidget);
  });

  testWidgets('signed-in home displays the team member names', (tester) async {
    await start(tester, connected: true);

    expect(find.text('Hubert Khouzam'), findsOneWidget);
    expect(find.text('Maxime Spencer'), findsOneWidget);
    expect(find.text('André LePatient Boumkwo Masse'), findsOneWidget);
    expect(find.text('Elias Dawiss'), findsOneWidget);
    expect(find.text('Amen Allah Ben Cheikh'), findsOneWidget);
    expect(find.text('Victor Popovic'), findsOneWidget);
    expect(
      tester.widget<Text>(find.text('Hubert Khouzam')).style?.color,
      AppTheme.purple,
    );
    expect(
      tester.widget<Text>(find.text('Maxime Spencer')).style?.color,
      AppTheme.lightBlue,
    );
  });

  testWidgets('login form waits for a validated profile before exposing home', (
    tester,
  ) async {
    final pending = Completer<UserProfile>();
    service.onLogin = () => pending.future;
    await start(tester);
    await tester.tap(find.byKey(const ValueKey('welcome-login-button')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('login-identifier')),
      'testName',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      ' password ',
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('login-button')));
    await tester.pump();
    expect(find.text('Connexion en cours…'), findsOneWidget);
    expect(find.text('Créer une partie'), findsNothing);
    expect(
      tester
          .widget<ElevatedButton>(find.byKey(const ValueKey('login-button')))
          .onPressed,
      isNull,
    );
    expect(service.lastIdentifier, 'testName');
    // The field never accepts a space, so the typed ones never reach the service.
    expect(service.lastPassword, 'password');
    pending.complete(testProfile);
    await tester.pump();
    await tester.pump();
    expect(find.text('Créer une partie'), findsOneWidget);
    expect(find.text('testName'), findsOneWidget);
    expect(find.byKey(const ValueKey('login-password')), findsNothing);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.text('Créer une partie'), findsOneWidget);
  });

  testWidgets('failed login stays public and shows a useful error', (
    tester,
  ) async {
    service.onLogin = () async =>
        throw const AuthServiceException(AuthErrorCode.invalidCredentials);
    await start(tester);
    await tester.tap(find.byKey(const ValueKey('welcome-login-button')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('login-identifier')),
      'testName',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'password',
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('login-button')));
    await tester.pumpAndSettle();
    expect(
      find.text('Pseudonyme, courriel ou mot de passe incorrect.'),
      findsOneWidget,
    );
    expect(find.text('Créer une partie'), findsNothing);
  });

  testWidgets('logout button removes home even if remote cleanup fails', (
    tester,
  ) async {
    service.onLogout = () async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    await start(tester, connected: true);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();
    expect(find.text('SE CONNECTER'), findsOneWidget);
    expect(find.text('Créer une partie'), findsNothing);
    expect(find.textContaining('Impossible de joindre'), findsOneWidget);
    // A failed remote cleanup is an error, not a logout confirmation.
    expect(find.text('Vous avez été déconnecté.'), findsNothing);
    await dismissAlert(tester);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.text('Créer une partie'), findsNothing);
  });

  testWidgets(
    'logout removes pushed pages AND dialogs; back cannot restore them',
    (tester) async {
      await start(tester, connected: true);
      final homeContext = tester.element(
        find.byKey(const ValueKey('logout-button')),
      );
      final oldNavigator = Navigator.of(homeContext);
      unawaited(
        oldNavigator.push(
          MaterialPageRoute<void>(
            builder: (_) => const Scaffold(body: Text('Protected nested page')),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      unawaited(
        showDialog<void>(
          context: tester.element(find.text('Protected nested page')),
          builder: (_) => const AlertDialog(content: Text('Protected dialog')),
        ),
      );
      await tester.pump();
      final pending = Completer<void>();
      service.onLogout = () => pending.future;
      final operation = auth.logout();
      await tester.pump();
      expect(
        find.text('Protected nested page', skipOffstage: false),
        findsNothing,
      );
      expect(find.text('Protected dialog', skipOffstage: false), findsNothing);
      expect(find.text('Déconnexion en cours…'), findsOneWidget);
      expect(oldNavigator.mounted, isFalse);
      pending.complete();
      await operation;
      await tester.pump();
      await dismissAlert(tester);
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(find.text('SE CONNECTER'), findsOneWidget);
      expect(find.text('Créer une partie'), findsNothing);
      await auth.login(identifier: 'secondTestName', password: 'password');
      await tester.pump();
      expect(
        find.text('Protected nested page', skipOffstage: false),
        findsNothing,
      );
      expect(find.text('Créer une partie'), findsOneWidget);
    },
  );

  testWidgets('logout and a second login replace the account name and avatar', (
    tester,
  ) async {
    const secondProfile = UserProfile(
      id: 'second-test-user-id',
      username: 'secondTestName',
      avatar: 'assets/profile-avatars/profile12.webp',
      isOnline: true,
      tutorialCompleted: true,
    );
    await start(tester);
    await tester.tap(find.byKey(const ValueKey('welcome-login-button')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('login-identifier')),
      testProfile.username,
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'firstPassword',
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('login-button')));
    await tester.pump();
    await tester.pump();
    expect(find.text(testProfile.username), findsOneWidget);
    expect(
      find.image(const AssetImage('assets/profile-avatars/profile1.webp')),
      findsOneWidget,
    );
    expect(find.byIcon(Icons.exit_to_app), findsOneWidget);

    final cleanup = Completer<void>();
    service.onLogout = () => cleanup.future;
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pump();
    expect(auth.user, isNull);
    expect(find.text(testProfile.username, skipOffstage: false), findsNothing);
    expect(find.byKey(const ValueKey('account-avatar')), findsNothing);
    cleanup.complete();
    await tester.pump();
    expect(service.logoutCalls, 1);
    expect(find.text('SE CONNECTER'), findsOneWidget);
    await dismissAlert(tester);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.byKey(const ValueKey('logout-button')), findsNothing);

    final login = Completer<UserProfile>();
    service.onLogin = () => login.future;
    await tester.tap(find.byKey(const ValueKey('welcome-login-button')));
    await tester.pumpAndSettle();
    // A new login form must not retain the previous account's credentials.
    for (final field in ['login-identifier', 'login-password']) {
      expect(
        tester.widget<TextField>(find.byKey(ValueKey(field))).controller!.text,
        isEmpty,
      );
    }
    await tester.enterText(
      find.byKey(const ValueKey('login-identifier')),
      secondProfile.username,
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'anotherPassword',
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('login-button')));
    await tester.pump();
    expect(auth.user, isNull);
    expect(find.byKey(const ValueKey('account-avatar')), findsNothing);
    login.complete(secondProfile);
    await tester.pump();
    await tester.pump();
    expect(auth.user?.id, secondProfile.id);
    expect(find.text(secondProfile.username), findsOneWidget);
    expect(find.text(testProfile.username, skipOffstage: false), findsNothing);
    expect(
      find.image(
        const AssetImage('assets/profile-avatars/profile1.webp'),
        skipOffstage: false,
      ),
      findsNothing,
    );
    expect(
      find.image(const AssetImage('assets/profile-avatars/profile12.webp')),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('create-game-button')), findsOneWidget);
    expect(find.byKey(const ValueKey('join-game-button')), findsOneWidget);
  });

  testWidgets('an unknown profile avatar keeps home and logout usable', (
    tester,
  ) async {
    service.onLogin = () async => const UserProfile(
      id: 'test-unknown-avatar',
      username: 'testName',
      avatar: 'unknown.webp',
      isOnline: true,
      tutorialCompleted: true,
    );
    await start(tester, connected: true);
    expect(
      find.descendant(
        of: find.byKey(const ValueKey('account-avatar')),
        matching: find.byIcon(Icons.person),
      ),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pump();
    expect(find.text('SE CONNECTER'), findsOneWidget);
  });

  testWidgets('a custom avatar photo takes priority over the predefined one', (
    tester,
  ) async {
    const photoUrl = 'https://example.test/avatars/test-user-id/avatar.jpg';
    service.onLogin = () async => const UserProfile(
      id: 'test-custom-avatar',
      username: 'testName',
      avatar: 'assets/profile-avatars/profile1.webp',
      isOnline: true,
      tutorialCompleted: true,
      customAvatarUrl: photoUrl,
    );
    await start(tester, connected: true);
    expect(find.image(const NetworkImage(photoUrl)), findsOneWidget);
    expect(
      find.image(const AssetImage('assets/profile-avatars/profile1.webp')),
      findsNothing,
    );
  });

  testWidgets('backgrounding keeps the authenticated session alive', (
    tester,
  ) async {
    await start(tester, connected: true);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pump();
    expect(auth.isAuthenticated, isTrue);
    expect(service.logoutCalls, 0);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(auth.isAuthenticated, isTrue);
    expect(service.logoutCalls, 0);
    expect(find.byKey(const ValueKey('account-avatar')), findsOneWidget);
    expect(find.byKey(const ValueKey('create-game-button')), findsOneWidget);
  });

  testWidgets('closing during login never publishes the late profile', (
    tester,
  ) async {
    await start(tester);
    final pending = Completer<UserProfile>();
    service.onLogin = () => pending.future;
    final login = auth.login(identifier: 'testName', password: 'password');
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.detached);
    await tester.pump();
    pending.complete(testProfile);
    expect(await login, isFalse);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
    expect(auth.user, isNull);
    expect(service.logoutCalls, 1);
    expect(find.text('SE CONNECTER'), findsOneWidget);
  });

  testWidgets('SDK session loss resets protected navigation', (tester) async {
    await start(tester, connected: true);
    service.events.add(null);
    await tester.pump();
    expect(find.text('SE CONNECTER'), findsOneWidget);
    expect(find.text('Créer une partie'), findsNothing);
  });

  testWidgets('rapid logout/login still discards the previous stack', (
    tester,
  ) async {
    await start(tester, connected: true);
    final navigator = Navigator.of(
      tester.element(find.byKey(const ValueKey('logout-button'))),
    );
    unawaited(
      navigator.push(
        MaterialPageRoute<void>(
          builder: (_) => const Scaffold(body: Text('Old account page')),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await auth.logout();
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pump();
    expect(find.text('Old account page', skipOffstage: false), findsNothing);
    expect(find.text('Créer une partie'), findsOneWidget);
  });

  for (final action in {
    'create-game-button': 'CREER UNE PARTIE',
    'join-game-button': 'JOINDRE UNE PARTIE',
  }.entries) {
    testWidgets('authenticated user can navigate to ${action.key}', (
      tester,
    ) async {
      await start(tester, connected: true);
      await tester.ensureVisible(find.byKey(ValueKey(action.key)));
      await tester.tap(find.byKey(ValueKey(action.key)));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text(action.value), findsOneWidget);
    });
  }
}
