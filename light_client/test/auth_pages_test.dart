import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_field_status.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/registration_result.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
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

  Finder key(String value) => find.byKey(ValueKey(value));
  Future<void> tap(WidgetTester tester, String value) async {
    await tester.pump();
    await tester.ensureVisible(key(value));
    await tester.pump();
    await tester.tap(key(value));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump();
  }

  Future<void> open(WidgetTester tester, String page) async {
    await tester.pumpWidget(InvasionApp(authState: auth));
    await tap(tester, 'welcome-$page-button');
  }

  Future<void> enter(WidgetTester tester, String name, String value) async {
    await tester.ensureVisible(key(name));
    await tester.pump();
    await tester.enterText(key(name), value);
    await tester.pump();
  }

  Future<void> fillSignup(WidgetTester tester) async {
    await enter(tester, 'signup-email', 'test@example.test');
    await enter(tester, 'signup-username', 'testName');
    await enter(tester, 'signup-password', 'Password123!');
    await enter(tester, 'signup-confirmation', 'Password123!');
    await tap(tester, 'signup-avatar-picker');
    await tap(tester, 'signup-avatar-1');
  }

  testWidgets(
    'entry, login and signup links preserve a single public back path',
    (tester) async {
      await open(tester, 'login');
      expect(key('login-forgot-password-link'), findsOneWidget);
      await tap(tester, 'login-signup-link');
      expect(key('signup-email'), findsOneWidget);
      expect(find.text('Déjà un compte ?'), findsOneWidget);
      await tap(tester, 'signup-login-link');
      expect(key('login-identifier'), findsOneWidget);
      await tap(tester, 'auth-back-button');
      expect(key('welcome-signup-button'), findsOneWidget);
      await tap(tester, 'welcome-signup-button');
      expect(key('signup-email'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      expect(key('welcome-login-button'), findsOneWidget);
      expect(service.loginCalls, 0);
      expect(service.registerCalls, 0);
    },
  );

  testWidgets('login opens the forgot-password page and comes back to it', (
    tester,
  ) async {
    await open(tester, 'login');
    await tap(tester, 'login-forgot-password-link');
    expect(key('forgot-email'), findsOneWidget);
    await tap(tester, 'auth-back-button');
    expect(key('login-identifier'), findsOneWidget);
  });

  testWidgets('login links stay on one line on a phone', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await open(tester, 'login');

    expect(
      tester.getCenter(key('login-signup-link')).dy,
      tester.getCenter(key('login-forgot-password-link')).dy,
    );
  });

  testWidgets('a completed password reset is confirmed on the login page', (
    tester,
  ) async {
    await open(tester, 'login');
    await tap(tester, 'login-forgot-password-link');

    Navigator.of(tester.element(key('forgot-email'))).pop(true);
    await tester.pumpAndSettle();

    expect(key('login-identifier'), findsOneWidget);
    expect(
      find.text(
        'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('empty login cannot submit and password can be revealed', (
    tester,
  ) async {
    await open(tester, 'login');
    expect(
      tester.widget<ElevatedButton>(key('login-button')).onPressed,
      isNull,
    );
    await enter(tester, 'login-identifier', 'test@example.test');
    expect(
      tester.widget<ElevatedButton>(key('login-button')).onPressed,
      isNull,
    );
    await enter(tester, 'login-password', 'x');
    await tester.pump();
    expect(
      tester.widget<ElevatedButton>(key('login-button')).onPressed,
      isNotNull,
    );
    expect(tester.widget<TextField>(key('login-password')).obscureText, isTrue);
    await tester.tap(find.byTooltip('Afficher le mot de passe'));
    await tester.pump();
    expect(
      tester.widget<TextField>(key('login-password')).obscureText,
      isFalse,
    );
  });

  testWidgets(
    'rapid button and keyboard submissions cause one login; navigation is blocked while loading',
    (tester) async {
      final pending = Completer<UserProfile>();
      service.onLogin = () => pending.future;
      await open(tester, 'login');
      await enter(tester, 'login-identifier', 'test@example.test');
      await enter(tester, 'login-password', ' password ');
      await tester.pump();
      final submit = tester
          .widget<ElevatedButton>(key('login-button'))
          .onPressed!;
      final keyboardSubmit = tester
          .widget<TextField>(key('login-password'))
          .onSubmitted!;
      submit();
      submit();
      keyboardSubmit(' password ');
      await tester.pump();
      expect(service.loginCalls, 1);
      expect(service.lastIdentifier, 'test@example.test');
      expect(
        tester.widget<TextButton>(key('login-signup-link')).onPressed,
        isNull,
      );
      expect(
        tester.widget<TextButton>(key('auth-back-button')).onPressed,
        isNull,
      );
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(key('login-identifier'), findsOneWidget);
      pending.complete(testProfile);
      await tester.pump();
      await tester.pump();
      expect(find.text('Créer une partie'), findsOneWidget);
    },
  );

  for (final error in [
    AuthErrorCode.invalidCredentials,
    AuthErrorCode.alreadyLoggedIn,
    AuthErrorCode.emailNotConfirmed,
    AuthErrorCode.profileUnavailable,
    AuthErrorCode.networkError,
    AuthErrorCode.serverError,
  ]) {
    testWidgets('login error $error is visible and retry succeeds', (
      tester,
    ) async {
      service.onLogin = () async => throw AuthServiceException(error);
      await open(tester, 'login');
      await enter(tester, 'login-identifier', 'testName');
      await enter(tester, 'login-password', 'password');
      await tap(tester, 'login-button');
      expect(find.text('OK'), findsOneWidget);
      expect(find.text('Créer une partie'), findsNothing);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(auth.error, isNull);
      service.onLogin = null;
      await tap(tester, 'login-button');
      expect(find.text('Créer une partie'), findsOneWidget);
    });
  }

  testWidgets('signup validates fields and avatar before calling the service', (
    tester,
  ) async {
    await open(tester, 'signup');
    expect(
      tester.widget<ElevatedButton>(key('signup-button')).onPressed,
      isNull,
    );
    tester
        .widget<TextField>(
          find.descendant(
            of: key('signup-confirmation'),
            matching: find.byType(TextField),
          ),
        )
        .onSubmitted!('');
    await tester.pump();
    expect(find.text('Entrez un courriel valide.'), findsOneWidget);
    expect(find.text('Choisissez un avatar.'), findsOneWidget);
    expect(service.registerCalls, 0);
    await fillSignup(tester);
    await enter(tester, 'signup-confirmation', 'Different123!');
    expect(
      tester.widget<ElevatedButton>(key('signup-button')).onPressed,
      isNull,
    );
    tester
        .widget<TextField>(
          find.descendant(
            of: key('signup-confirmation'),
            matching: find.byType(TextField),
          ),
        )
        .onSubmitted!('Different123!');
    await tester.pump();
    expect(
      find.text('Les mots de passe ne correspondent pas.'),
      findsOneWidget,
    );
    expect(service.registerCalls, 0);
  });

  testWidgets(
    'signup preserves the heavy avatar path and returns to login without authenticating',
    (tester) async {
      final pending = Completer<RegistrationResult>();
      service.onRegister = () => pending.future;
      await open(tester, 'signup');
      await fillSignup(tester);
      await tester.ensureVisible(key('signup-button'));
      final submit = tester
          .widget<ElevatedButton>(key('signup-button'))
          .onPressed!;
      submit();
      submit();
      await tester.pump();
      expect(service.registerCalls, 1);
      expect(service.registrationFields, {
        'email': 'test@example.test',
        'username': 'testName',
        'password': 'Password123!',
        'passwordConfirmation': 'Password123!',
        'avatar': const PredefinedAvatar(
          'assets/profile-avatars/profile1.webp',
        ),
      });
      expect(auth.isAuthenticated, isFalse);
      expect(
        tester.widget<TextButton>(key('signup-login-link')).onPressed,
        isNull,
      );
      await tester.binding.handlePopRoute();
      await tester.pump();
      expect(key('signup-email'), findsOneWidget);
      pending.complete(
        const RegistrationResult(
          profile: testProfile,
          cleanupCode: AuthErrorCode.networkError,
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      expect(key('login-identifier'), findsOneWidget);
      expect(find.textContaining('Compte créé !'), findsOneWidget);
      expect(find.textContaining('Le compte est bien créé.'), findsOneWidget);
      expect(auth.isAuthenticated, isFalse);
      expect(service.loginCalls, 0);
    },
  );

  testWidgets(
    'partial creation is reported without navigating or losing input',
    (tester) async {
      service.onRegister = () async => throw const RegistrationException(
        AuthErrorCode.profileCreationFailed,
        accountMayExist: true,
        rollbackCode: AuthErrorCode.networkError,
      );
      await open(tester, 'signup');
      await fillSignup(tester);
      await tap(tester, 'signup-button');
      expect(
        find.textContaining('Un compte incomplet peut subsister.'),
        findsOneWidget,
      );
      expect(key('signup-email'), findsOneWidget);
      expect(auth.user, isNull);
    },
  );

  for (final code in [
    AuthErrorCode.emailAlreadyUsed,
    AuthErrorCode.usernameAlreadyUsed,
  ]) {
    testWidgets('signup displays server duplicate $code and remains public', (
      tester,
    ) async {
      service.onRegister = () async =>
          throw RegistrationException(code, accountMayExist: false);
      await open(tester, 'signup');
      await fillSignup(tester);
      await tap(tester, 'signup-button');
      expect(
        find.text(
          code == AuthErrorCode.emailAlreadyUsed
              ? 'Ce courriel est déjà utilisé.'
              : 'Ce pseudonyme est déjà utilisé.',
        ),
        findsOneWidget,
      );
      expect(key('signup-email'), findsOneWidget);
      expect(auth.isAuthenticated, isFalse);
    });
  }

  testWidgets('late availability results do not overwrite a newer username', (
    tester,
  ) async {
    final oldResult = Completer<bool>();
    service.onUsernameCheck = (value) async =>
        value == 'oldName' ? oldResult.future : true;
    await open(tester, 'signup');
    await enter(tester, 'signup-username', 'oldName');
    await tester.pump(const Duration(milliseconds: 401));
    await enter(tester, 'signup-username', 'newName');
    await tester.pump(const Duration(milliseconds: 401));
    await tester.pump();
    oldResult.complete(false);
    await tester.pump();
    expect(
      tester
          .widget<FieldStatusIcon>(key('username-availability'))
          .status
          ?.isValid,
      isTrue,
    );
    expect(find.byIcon(Icons.check), findsOneWidget);
  });

  testWidgets('availability distinguishes duplicates from request failures', (
    tester,
  ) async {
    service.onEmailCheck = (_) async => false;
    service.onUsernameCheck = (_) async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    await open(tester, 'signup');
    await enter(tester, 'signup-email', 'test@example.test');
    await enter(tester, 'signup-username', 'testName');
    await tester.pump(const Duration(milliseconds: 401));
    await tester.pump();
    final email = tester.widget<FieldStatusIcon>(key('email-availability'));
    expect(email.status?.isValid, isFalse);
    expect(email.status?.message, 'Un compte existe déjà avec ce courriel.');
    expect(
      tester
          .widget<FieldStatusIcon>(key('username-availability'))
          .status
          ?.isValid,
      isNull,
    );
    expect(find.textContaining('Vérification indisponible'), findsOneWidget);
  });

  testWidgets(
    'signup remains scrollable on a small landscape screen with keyboard',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(640, 360));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      tester.view.viewInsets = const FakeViewPadding(bottom: 120);
      addTearDown(tester.view.resetViewInsets);
      await open(tester, 'signup');
      await fillSignup(tester);
      await tester.ensureVisible(key('signup-button'));
      expect(tester.takeException(), isNull);
    },
  );

  Future<void> logIn(WidgetTester tester) async {
    await open(tester, 'login');
    await enter(tester, 'login-identifier', 'testName');
    await enter(tester, 'login-password', 'password');
    await tap(tester, 'login-button');
    expect(find.text('Créer une partie'), findsOneWidget);
  }

  testWidgets('a requested logout is confirmed by a modal once', (
    tester,
  ) async {
    await logIn(tester);
    await auth.logout();
    await tester.pumpAndSettle();
    expect(find.text('Vous avez été déconnecté.'), findsOneWidget);
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    expect(find.text('Vous avez été déconnecté.'), findsNothing);
    expect(key('welcome-login-button'), findsOneWidget);
  });

  testWidgets('a session ended by Supabase is announced as expired', (
    tester,
  ) async {
    await logIn(tester);
    service.events.add(null);
    await tester.pumpAndSettle();
    expect(find.textContaining('Votre session a expiré'), findsOneWidget);
    expect(find.text('Vous avez été déconnecté.'), findsNothing);
  });

  testWidgets('signup marks an invalid email and a mismatch inside fields', (
    tester,
  ) async {
    await open(tester, 'signup');
    await enter(tester, 'signup-email', 'not-an-email');
    await enter(tester, 'signup-password', 'Password123!');
    await enter(tester, 'signup-confirmation', 'Password124!');
    await tester.pump(const Duration(milliseconds: 401));
    FieldStatus? status(String name) =>
        tester.widget<FieldStatusIcon>(key(name)).status;
    expect(status('email-availability')?.isValid, isFalse);
    expect(status('password-status')?.isValid, isTrue);
    expect(status('confirmation-status')?.isValid, isFalse);
    expect(
      status('confirmation-status')?.message,
      'Les mots de passe ne correspondent pas.',
    );
  });

  testWidgets('no space can be typed in any signup or login field', (
    tester,
  ) async {
    String text(String name) => tester
        .widget<TextField>(
          find.descendant(
            of: key(name),
            matching: find.byType(TextField),
            matchRoot: true,
          ),
        )
        .controller!
        .text;

    await open(tester, 'signup');
    await enter(tester, 'signup-email', ' a b@c.test ');
    await enter(tester, 'signup-username', 'te st');
    await enter(tester, 'signup-password', 'Password 123!');
    await enter(tester, 'signup-confirmation', 'Password 123!');
    expect(text('signup-email'), 'ab@c.test');
    expect(text('signup-username'), 'test');
    expect(text('signup-password'), 'Password123!');
    expect(text('signup-confirmation'), 'Password123!');
    expect(
      tester.widget<FieldStatusIcon>(key('password-status')).status?.isValid,
      isTrue,
    );

    await tap(tester, 'signup-login-link');
    await enter(tester, 'login-identifier', ' test ');
    await enter(tester, 'login-password', 'Pass word1!');
    expect(text('login-identifier'), 'test');
    expect(text('login-password'), 'Password1!');
  });
}
