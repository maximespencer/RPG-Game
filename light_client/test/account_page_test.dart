import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/account/account_page.dart';
import 'package:flutter_application_1/features/account/user_statistics_service.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_password_rules.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_avatar_picker.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/locale/app_locale.dart';
import 'package:flutter_application_1/shared/locale/app_locale_scope.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_application_1/shared/theme/app_palette.dart';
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

  Future<void> cachePhoto(WidgetTester tester, String url) async {
    // Keep the real NetworkImage provider while avoiding HTTP in widget tests.
    await tester.runAsync(() async {
      final image = await decodeImageFromList(
        base64Decode(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        ),
      );
      PaintingBinding.instance.imageCache.putIfAbsent(
        NetworkImage(url),
        () =>
            OneFrameImageStreamCompleter(Future.value(ImageInfo(image: image))),
      );
    });
    addTearDown(PaintingBinding.instance.imageCache.clear);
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

  testWidgets('password criteria remain readable on the light account panel', (
    tester,
  ) async {
    service.onLogin = () async => testProfile.copyWith(theme: 'light');
    await openAccountPage(tester);
    await tap(tester, 'account-tab-security');
    await tester.pumpAndSettle();

    final rules = find.byType(AuthPasswordRules);
    final labels = find.descendant(of: rules, matching: find.byType(Text));
    final icons = find.descendant(of: rules, matching: find.byType(Icon));
    expect(labels, findsNWidgets(5));
    expect(icons, findsNWidgets(5));

    void expectReadableCriteria(Color color) {
      for (final label in tester.widgetList<Text>(labels)) {
        expect(label.style!.color, color);
        expect(label.style!.fontSize, greaterThanOrEqualTo(14));
        final contrast =
            (AppPalette.light.surface.computeLuminance() + 0.05) /
            (color.computeLuminance() + 0.05);
        expect(contrast, greaterThanOrEqualTo(4.5));
      }
      for (final icon in tester.widgetList<Icon>(icons)) {
        expect(icon.color, color);
      }
    }

    expectReadableCriteria(AppPalette.light.onBackground);
    await tester.enterText(key('account-new-password-field'), 'Password123!');
    await tester.pump();
    expectReadableCriteria(const Color(0xFF176451));

    await tester.enterText(key('account-new-password-field'), '');
    await auth.updateTheme('dark');
    await tester.pumpAndSettle();
    for (final label in tester.widgetList<Text>(labels)) {
      expect(label.style!.color, AppPalette.dark.onBackgroundMuted);
    }
    await auth.updateTheme('light');
    await tester.pumpAndSettle();
    expectReadableCriteria(AppPalette.light.onBackground);
  });

  testWidgets('the danger zone warning stays readable on both themes', (
    tester,
  ) async {
    service.onLogin = () async => testProfile.copyWith(theme: 'light');
    await openAccountPage(tester);
    await tap(tester, 'account-tab-account');
    await tester.pumpAndSettle();

    final warning = find.byKey(const ValueKey('account-delete-warning'));
    expect(
      tester.widget<Text>(warning).style!.color,
      AppPalette.light.onBackgroundMuted,
    );

    await auth.updateTheme('dark');
    await tester.pumpAndSettle();
    expect(tester.widget<Text>(warning).style!.color, Colors.white70);
  });

  testWidgets('statistics tab reads and displays both game modes', (
    tester,
  ) async {
    await auth.login(identifier: 'testName', password: 'password');
    final statistics = UserStatisticsService(
      client: MockClient(
        (_) async => http.Response(
          '[{"mode":"classic","gamesPlayed":4,"gamesWon":2,"averageGameLengthSeconds":125},'
          '{"mode":"ctf","gamesPlayed":3,"gamesWon":1,"averageGameLengthSeconds":3661}]',
          200,
        ),
      ),
      accessToken: () => 'token-123',
    );
    addTearDown(statistics.dispose);

    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: AppLocaleScope(
          locale: AppLocale(),
          child: MaterialApp(
            theme: AppTheme.dark(),
            locale: const Locale('fr'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: AccountPage(statisticsService: statistics),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tap(tester, 'account-tab-statistics');
    await tester.pumpAndSettle();

    expect(find.text('Classique'), findsOneWidget);
    expect(find.text('Capture du drapeau'), findsOneWidget);
    expect(find.text('4'), findsOneWidget);
    expect(find.text('2'), findsOneWidget);
    expect(find.text('01:01:01'), findsOneWidget);
  });

  testWidgets(
    'editing the username checks availability only on save, then saves it',
    (tester) async {
      await openAccountPage(tester);

      await tester.enterText(key('account-username-field'), 'newName');
      await tester.pump();
      // Mirrors heavy: nothing is checked while typing, so Save is clickable
      // right away and no message has appeared yet.
      expect(
        tester.widget<ElevatedButton>(key('account-save-username')).onPressed,
        isNotNull,
      );
      expect(service.usernameCheckCalls, 0);

      await tap(tester, 'account-save-username');
      await tester.pumpAndSettle();

      expect(service.lastUsername, 'newName');
      expect(auth.user?.username, 'newName');
      expect(find.text('OK'), findsOneWidget);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
    },
  );

  testWidgets('pressing enter in the username field saves it', (tester) async {
    await openAccountPage(tester);

    await tester.enterText(key('account-username-field'), 'newName');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();

    expect(service.lastUsername, 'newName');
    expect(auth.user?.username, 'newName');
  });

  testWidgets(
    'a taken username is only revealed after attempting to save, not while typing',
    (tester) async {
      service.onUsernameCheck = (_) async => false;
      await openAccountPage(tester);

      await tester.enterText(key('account-username-field'), 'taken');
      await tester.pump();
      expect(
        tester.widget<ElevatedButton>(key('account-save-username')).onPressed,
        isNotNull,
      );
      // Still nothing checked or shown purely from typing.
      expect(service.usernameCheckCalls, 0);
      expect(find.text('Ce pseudonyme est déjà utilisé.'), findsNothing);

      await tap(tester, 'account-save-username');
      await tester.pumpAndSettle();

      expect(service.updateUsernameCalls, 0);
      expect(auth.user?.username, 'testName');
      // Mirrors heavy: a plain message under the field, not a popup.
      expect(find.text('OK'), findsNothing);
      expect(find.text('Ce pseudonyme est déjà utilisé.'), findsOneWidget);
    },
  );

  testWidgets(
    'switching language retranslates an already-shown message, like heavy',
    (tester) async {
      service.onUsernameCheck = (_) async => false;
      await openAccountPage(tester);

      await tester.enterText(key('account-username-field'), 'taken');
      await tester.pump();
      await tap(tester, 'account-save-username');
      await tester.pumpAndSettle();
      expect(find.text('Ce pseudonyme est déjà utilisé.'), findsOneWidget);

      await tap(tester, 'account-tab-preferences');
      await tap(tester, 'language-option-en');
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      await tap(tester, 'account-tab-profile');

      // Now in English, with no retyping or re-saving - heavy's message
      // follows the active language immediately, same as every other label.
      expect(find.text('This username is already taken.'), findsOneWidget);
      expect(find.text('Ce pseudonyme est déjà utilisé.'), findsNothing);
    },
  );

  testWidgets('a taken username reverts the local change and reports failure', (
    tester,
  ) async {
    service.onUpdateUsername = (_) async =>
        throw Exception('username already used');
    await openAccountPage(tester);

    await tester.enterText(key('account-username-field'), 'newName');
    await tester.pump();
    await tap(tester, 'account-save-username');
    await tester.pumpAndSettle();

    expect(auth.user?.username, 'testName');
  });

  testWidgets(
    'editing the email checks availability only on save, then saves it',
    (tester) async {
      await openAccountPage(tester);

      await tester.enterText(key('account-email-field'), 'new@example.test');
      await tester.pump();
      expect(
        tester.widget<ElevatedButton>(key('account-save-email')).onPressed,
        isNotNull,
      );
      expect(service.emailCheckCalls, 0);

      await tap(tester, 'account-save-email');
      await tester.pumpAndSettle();

      expect(service.lastNewEmail, 'new@example.test');
      expect(auth.user?.email, 'new@example.test');
      expect(find.text('OK'), findsOneWidget);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
    },
  );

  testWidgets('pressing enter in the email field saves it', (tester) async {
    await openAccountPage(tester);

    await tester.enterText(key('account-email-field'), 'new@example.test');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();

    expect(service.lastNewEmail, 'new@example.test');
    expect(auth.user?.email, 'new@example.test');
  });

  testWidgets(
    'a taken email is only revealed after attempting to save, not while typing',
    (tester) async {
      service.onEmailCheck = (_) async => false;
      await openAccountPage(tester);

      await tester.enterText(key('account-email-field'), 'taken@example.test');
      await tester.pump();
      expect(
        tester.widget<ElevatedButton>(key('account-save-email')).onPressed,
        isNotNull,
      );
      expect(service.emailCheckCalls, 0);
      expect(
        find.text('Un compte existe déjà avec ce courriel.'),
        findsNothing,
      );

      await tap(tester, 'account-save-email');
      await tester.pumpAndSettle();

      expect(service.updateEmailCalls, 0);
      expect(find.text('OK'), findsNothing);
      expect(
        find.text('Un compte existe déjà avec ce courriel.'),
        findsOneWidget,
      );
    },
  );

  testWidgets('a taken email reverts the local change and reports failure', (
    tester,
  ) async {
    service.onUpdateEmail = (_) async => throw Exception('email already used');
    await openAccountPage(tester);

    await tester.enterText(key('account-email-field'), 'new@example.test');
    await tester.pump();
    await tap(tester, 'account-save-email');
    await tester.pumpAndSettle();

    expect(auth.user?.email, isNot('new@example.test'));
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
    expect(auth.user?.avatar, 'assets/profile-avatars/profile2.webp');
  });

  testWidgets(
    'a captured photo stays visible after saving and reopening profile',
    (tester) async {
      await cachePhoto(tester, 'https://example.test/photo.jpg');
      await openAccountPage(tester);
      final bytes = base64Decode(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      );
      service.onUpdateAvatarUploaded = (uploaded) async {
        expect(uploaded, bytes);
        return (
          avatar: null,
          customAvatarPath: 'test-user-id/photo.jpg',
          customAvatarUrl: 'https://example.test/photo.jpg',
        );
      };

      CircleAvatar preview() => tester.widget<CircleAvatar>(
        find.descendant(
          of: key('signup-avatar-picker'),
          matching: find.byType(CircleAvatar),
        ),
      );

      tester
          .widget<AuthAvatarPicker>(find.byType(AuthAvatarPicker))
          .onChanged(CapturedAvatar(bytes));
      await tester.pumpAndSettle();
      expect(preview().foregroundImage, MemoryImage(bytes));
      expect(auth.user?.customAvatarUrl, isNull);

      await tap(tester, 'account-save-avatar');
      await tester.pumpAndSettle();
      expect(service.updateAvatarCalls, 1);
      expect(auth.user?.displayAvatar, 'https://example.test/photo.jpg');
      expect(
        preview().foregroundImage,
        const NetworkImage('https://example.test/photo.jpg'),
      );
      expect(
        tester.widget<ElevatedButton>(key('account-save-avatar')).onPressed,
        isNull,
      );
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();

      Navigator.of(tester.element(find.byType(AccountPage))).pop();
      await tester.pumpAndSettle();
      expect(
        find.image(const NetworkImage('https://example.test/photo.jpg')),
        findsOneWidget,
      );
      await tap(tester, 'account-profile-link');
      await tester.pumpAndSettle();
      expect(
        preview().foregroundImage,
        const NetworkImage('https://example.test/photo.jpg'),
      );

      // Even the original predefined avatar must replace an equipped photo.
      await tap(tester, 'signup-avatar-picker');
      await tester.pumpAndSettle();
      await tap(tester, 'signup-avatar-1');
      await tester.pumpAndSettle();
      expect(preview().foregroundImage, AssetImage(testProfile.avatar));
      await tap(tester, 'account-save-avatar');
      await tester.pumpAndSettle();
      expect(service.lastPreviousCustomAvatarPath, 'test-user-id/photo.jpg');
      expect(auth.user?.customAvatarUrl, isNull);
      expect(preview().foregroundImage, AssetImage(testProfile.avatar));
    },
  );

  testWidgets('profile displays an existing uploaded photo on opening', (
    tester,
  ) async {
    const photoUrl = 'https://example.test/existing-photo.jpg';
    await cachePhoto(tester, photoUrl);
    service.onLogin = () async => testProfile.copyWith(
      customAvatarPath: 'test-user-id/existing-photo.jpg',
      customAvatarUrl: photoUrl,
    );
    await openAccountPage(tester);
    expect(
      tester
          .widget<CircleAvatar>(
            find.descendant(
              of: key('signup-avatar-picker'),
              matching: find.byType(CircleAvatar),
            ),
          )
          .foregroundImage,
      const NetworkImage(photoUrl),
    );
    expect(
      tester.widget<ElevatedButton>(key('account-save-avatar')).onPressed,
      isNull,
    );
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

  testWidgets('pressing enter in the new password field saves it', (
    tester,
  ) async {
    await openAccountPage(tester);
    await tap(tester, 'account-tab-security');

    await tester.enterText(
      key('account-confirm-password-field'),
      'Password123!',
    );
    await tester.pump();
    await tester.enterText(key('account-new-password-field'), 'Password123!');
    await tester.pump();

    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();

    expect(service.lastNewPassword, 'Password123!');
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

  group('tutorial in preferences', () {
    Future<void> openPreferencesAs(
      WidgetTester tester, {
      String? tutorialStep,
      bool tutorialCompleted = false,
    }) async {
      service.onLogin = () async => testProfile.copyWith(
        tutorialStep: tutorialStep,
        tutorialCompleted: tutorialCompleted,
      );
      await openAccountPage(tester);
      await tap(tester, 'account-tab-preferences');
    }

    testWidgets('offers to resume the tutorial at the saved step', (
      tester,
    ) async {
      await openPreferencesAs(tester, tutorialStep: 'shop');
      expect(find.text('Reprendre (étape 10 / 16)'), findsOneWidget);

      await tap(tester, 'tutorial-resume');
      await tester.pumpAndSettle();

      expect(find.text('Étape 10 / 16'), findsOneWidget);
    });

    // A null tutorial_step can't outlive the first login: opening the
    // tutorial saves 'welcome' right away. fromId(null) is unit-tested in
    // tutorial_overlay_test.dart.
    testWidgets('a first login closed on card 1 resumes at step 1', (
      tester,
    ) async {
      service.onLogin = () async => UserProfile(
        id: testProfile.id,
        username: testProfile.username,
        avatar: testProfile.avatar,
        isOnline: true,
      );
      await auth.login(identifier: 'testName', password: 'password');
      await tester.pumpWidget(InvasionApp(authState: auth));
      await tester.pumpAndSettle();
      // The first login opens the tutorial; close it right away.
      await tap(tester, 'tutorial-close');
      await tester.pumpAndSettle();
      await tap(tester, 'account-profile-link');
      await tester.pumpAndSettle();
      await tap(tester, 'account-tab-preferences');

      expect(find.text('Reprendre (étape 1 / 16)'), findsOneWidget);
    });

    testWidgets('a saved step that no longer exists resumes at step 1', (
      tester,
    ) async {
      await openPreferencesAs(tester, tutorialStep: 'sanctuary');

      expect(find.text('Reprendre (étape 1 / 16)'), findsOneWidget);
    });

    testWidgets('a finished tutorial only offers restart', (tester) async {
      await openPreferencesAs(
        tester,
        tutorialStep: 'done',
        tutorialCompleted: true,
      );
      expect(key('tutorial-resume'), findsNothing);

      await tap(tester, 'tutorial-restart');
      await tester.pumpAndSettle();

      expect(find.text('Étape 1 / 16'), findsOneWidget);
      expect(service.lastTutorialCompleted, isFalse);
    });
  });
}
