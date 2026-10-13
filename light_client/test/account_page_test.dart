import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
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
  });

  Finder key(String value) => find.byKey(ValueKey(value));

  Future<void> tap(WidgetTester tester, String value) async {
    await tester.pump();
    await tester.ensureVisible(key(value));
    await tester.pump();
    await tester.tap(key(value));
    await tester.pump();
  }

  Future<void> openAccountPage(WidgetTester tester) async {
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpWidget(InvasionApp(authState: auth));
    await tester.pumpAndSettle();
    await tap(tester, 'account-profile-link');
    await tester.pumpAndSettle();
  }

  testWidgets(
    'tapping the username opens the account page on the profile tab',
    (tester) async {
      await openAccountPage(tester);
      expect(key('account-username-field'), findsOneWidget);
      expect(key('account-new-password-field'), findsNothing);
    },
  );

  testWidgets(
    'tapping the gear icon opens the account page on the preferences tab',
    (tester) async {
      await auth.login(identifier: 'testName', password: 'password');
      await tester.pumpWidget(InvasionApp(authState: auth));
      await tester.pumpAndSettle();
      await tap(tester, 'settings-button');
      await tester.pumpAndSettle();
      expect(key('theme-option-dark'), findsOneWidget);
      expect(key('account-username-field'), findsNothing);
    },
  );

  testWidgets('switching tabs shows each section', (tester) async {
    await openAccountPage(tester);

    await tap(tester, 'account-tab-security');
    expect(key('account-new-password-field'), findsOneWidget);

    await tap(tester, 'account-tab-preferences');
    expect(key('theme-option-dark'), findsOneWidget);

    await tap(tester, 'account-tab-account');
    expect(key('account-logout-button'), findsOneWidget);
    expect(key('account-delete-button'), findsOneWidget);

    await tap(tester, 'account-tab-profile');
    expect(key('account-username-field'), findsOneWidget);
  });

  testWidgets('editing the username checks availability then saves it', (
    tester,
  ) async {
    await openAccountPage(tester);

    await tester.enterText(key('account-username-field'), 'newName');
    await tester.pump();
    // The save button stays disabled until the debounced availability
    // check (same 400ms as signup) resolves.
    expect(
      tester.widget<ElevatedButton>(key('account-save-username')).onPressed,
      isNull,
    );
    await tester.pump(const Duration(milliseconds: 401));
    await tester.pump();

    await tap(tester, 'account-save-username');
    await tester.pumpAndSettle();

    expect(service.lastUsername, 'newName');
    expect(auth.user?.username, 'newName');
    expect(find.text('OK'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
  });

  testWidgets('a taken username reverts the local change and reports failure', (
    tester,
  ) async {
    service.onUpdateUsername = (_) async =>
        throw Exception('username already used');
    await openAccountPage(tester);

    await tester.enterText(key('account-username-field'), 'newName');
    await tester.pump(const Duration(milliseconds: 401));
    await tester.pump();
    await tap(tester, 'account-save-username');
    await tester.pumpAndSettle();

    expect(auth.user?.username, 'testName');
  });

  testWidgets('picking a different avatar enables and performs save', (
    tester,
  ) async {
    await openAccountPage(tester);

    expect(
      tester.widget<ElevatedButton>(key('account-save-avatar')).onPressed,
      isNull,
    );

    await tap(tester, 'signup-avatar-picker');
    await tester.pumpAndSettle();
    await tap(tester, 'signup-avatar-2');
    await tester.pumpAndSettle();

    await tap(tester, 'account-save-avatar');
    await tester.pumpAndSettle();

    expect(service.updateAvatarCalls, 1);
    expect(auth.user?.avatar, 'assets/images/avatar2.webp');
  });

  testWidgets('entering a valid new password enables and performs save', (
    tester,
  ) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-security');

    await tester.enterText(key('account-new-password-field'), 'Password123!');
    await tester.pump();
    expect(
      tester.widget<ElevatedButton>(key('account-save-password')).onPressed,
      isNull,
    );
    await tester.enterText(
      key('account-confirm-password-field'),
      'Password123!',
    );
    await tester.pump();

    await tap(tester, 'account-save-password');
    await tester.pumpAndSettle();

    expect(service.lastNewPassword, 'Password123!');
    expect(
      tester
          .widget<TextField>(key('account-new-password-field'))
          .controller!
          .text,
      isEmpty,
    );
  });

  testWidgets('preferences tab picks a theme and persists it', (tester) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-preferences');

    expect(
      tester.widget<Icon>(
        find.descendant(
          of: key('theme-option-dark'),
          matching: find.byIcon(Icons.radio_button_checked),
        ),
      ),
      isNotNull,
    );

    await tap(tester, 'theme-option-light');
    await tester.pumpAndSettle();

    expect(service.lastTheme, 'light');
    expect(auth.user?.theme, 'light');
    // Picking a theme must report back, unlike the pre-fix silent no-op.
    expect(find.text('OK'), findsOneWidget);
  });

  testWidgets('re-selecting the already-active theme is a silent no-op', (
    tester,
  ) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-preferences');

    await tap(tester, 'theme-option-dark');
    await tester.pumpAndSettle();

    expect(service.updateThemeCalls, 0);
    expect(find.text('OK'), findsNothing);
  });

  testWidgets('preferences tab picks a language and persists it', (
    tester,
  ) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-preferences');

    await tap(tester, 'language-option-en');
    await tester.pumpAndSettle();

    expect(auth.user?.language, 'en');
    expect(find.text('OK'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
  });

  testWidgets('logout button signs the user out', (tester) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-account');

    await tap(tester, 'account-logout-button');
    await tester.pumpAndSettle();

    expect(auth.isAuthenticated, isFalse);
    expect(service.logoutCalls, 1);
  });

  testWidgets(
    'delete account requires the exact keyword and deletes on confirm',
    (tester) async {
      await openAccountPage(tester);
      await tap(tester, 'account-tab-account');

      await tap(tester, 'account-delete-button');
      await tester.pumpAndSettle();

      expect(
        tester.widget<OutlinedButton>(key('delete-account-confirm')).onPressed,
        isNull,
      );

      await tester.enterText(key('delete-account-confirm-field'), 'wrong');
      await tester.pump();
      expect(
        tester.widget<OutlinedButton>(key('delete-account-confirm')).onPressed,
        isNull,
      );

      await tester.enterText(key('delete-account-confirm-field'), 'SUPPRIMER');
      await tester.pump();
      expect(
        tester.widget<OutlinedButton>(key('delete-account-confirm')).onPressed,
        isNotNull,
      );

      await tap(tester, 'delete-account-confirm');
      await tester.pumpAndSettle();

      expect(service.deleteAccountCalls, 1);
      expect(auth.isAuthenticated, isFalse);
    },
  );

  testWidgets('cancelling the delete dialog keeps the account', (tester) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-account');

    await tap(tester, 'account-delete-button');
    await tester.pumpAndSettle();

    await tap(tester, 'delete-account-cancel');
    await tester.pumpAndSettle();

    expect(service.deleteAccountCalls, 0);
    expect(auth.isAuthenticated, isTrue);
    expect(key('account-delete-button'), findsOneWidget);
  });
}
