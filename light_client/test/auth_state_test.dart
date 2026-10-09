import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/auth/registration_result.dart';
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

  Future<bool> login() =>
      auth.login(identifier: 'testName', password: ' password ');

  Future<RegistrationResult?> register() => auth.register(
    email: 'test@example.test',
    username: 'testName',
    password: 'Password123!',
    passwordConfirmation: 'Password123!',
    avatar: const PredefinedAvatar('assets/images/avatar1.webp'),
  );

  test(
    'registration locks other submissions and never publishes a user',
    () async {
      final pending = Completer<RegistrationResult>();
      service.onRegister = () => pending.future;
      final operation = register();
      expect(auth.isRegistering, isTrue);
      expect(await login(), isFalse);
      expect(await register(), isNull);
      await auth.logout();
      expect(service.logoutCalls, 0);
      expect(service.registerCalls, 1);
      pending.complete(const RegistrationResult(profile: testProfile));
      expect(await operation, isNotNull);
      expect(auth.status, AuthStatus.unauthenticated);
      expect(auth.user, isNull);
      expect(auth.isBusy, isFalse);
      expect(await login(), isTrue);
    },
  );

  test(
    'registration preserves partial-creation details and clears stale errors',
    () async {
      const failure = RegistrationException(
        AuthErrorCode.profileCreationFailed,
        accountMayExist: true,
        rollbackCode: AuthErrorCode.networkError,
      );
      service.onRegister = () async => throw failure;
      expect(await register(), isNull);
      expect(auth.error, same(failure));
      expect(auth.isBusy, isFalse);
      auth.clearError();
      expect(auth.error, isNull);
    },
  );

  test('starts unauthenticated and publishes the profile only after login completes', () async {
    final pending = Completer<UserProfile>();
    service.onLogin = () => pending.future;
    expect(auth.status, AuthStatus.unauthenticated);
    expect(auth.user, isNull);
    final operation = login();
    expect(auth.status, AuthStatus.authenticating);
    expect(auth.isBusy, isTrue);
    expect(auth.user, isNull);
    expect(await login(), isFalse);
    expect(service.loginCalls, 1);
    pending.complete(testProfile);
    expect(await operation, isTrue);
    expect(auth.status, AuthStatus.authenticated);
    expect(auth.user, same(testProfile));
    expect(auth.isBusy, isFalse);
    expect(service.lastPassword, ' password ');
    expect(await login(), isFalse);
    expect(auth.user, same(testProfile));
  });

  test(
    'failed login preserves the domain error and a retry clears it',
    () async {
      const failure = AuthServiceException(
        AuthErrorCode.invalidCredentials,
        cleanupCode: AuthErrorCode.networkError,
      );
      service.onLogin = () async => throw failure;
      expect(await login(), isFalse);
      expect(auth.status, AuthStatus.unauthenticated);
      expect(auth.user, isNull);
      expect(auth.error, same(failure));
      service.onLogin = null;
      expect(await login(), isTrue);
      expect(auth.error, isNull);
    },
  );

  test(
    'logout revokes access before network cleanup and stays closed on failure',
    () async {
      await login();
      final oldRevision = auth.sessionRevision;
      final pending = Completer<void>();
      service.onLogout = () => pending.future;
      final operation = auth.logout();
      expect(auth.status, AuthStatus.unauthenticated);
      expect(auth.user, isNull);
      expect(auth.isSigningOut, isTrue);
      expect(auth.sessionRevision, greaterThan(oldRevision));
      expect(await login(), isFalse);
      await auth.logout();
      expect(service.logoutCalls, 1);
      pending.completeError(
        const AuthServiceException(AuthErrorCode.networkError),
      );
      await operation;
      expect(auth.status, AuthStatus.unauthenticated);
      expect(auth.isBusy, isFalse);
      expect(auth.error?.code, AuthErrorCode.networkError);
    },
  );

  for (final fails in [false, true]) {
    test(
      'logout during pending login ($fails failure) never republishes a user',
      () async {
        final pending = Completer<UserProfile>();
        service.onLogin = () => pending.future;
        final signingIn = login();
        final signingOut = auth.logout();
        expect(auth.status, AuthStatus.unauthenticated);
        expect(service.logoutCalls, 0);
        if (fails) {
          pending.completeError(
            const AuthServiceException(AuthErrorCode.invalidCredentials),
          );
        } else {
          pending.complete(testProfile);
        }
        expect(await signingIn, isFalse);
        await signingOut;
        expect(service.logoutCalls, 1);
        expect(auth.user, isNull);
        expect(auth.status, AuthStatus.unauthenticated);
        expect(auth.isBusy, isFalse);
        service.onLogin = null;
        expect(await login(), isTrue);
      },
    );
  }

  test(
    'SDK session loss revokes access, transient stream errors do not',
    () async {
      await login();
      service.events.addError(StateError('transient refresh failure'));
      expect(auth.isAuthenticated, isTrue);
      service.events.add(null);
      expect(auth.isAuthenticated, isFalse);
      expect(auth.user, isNull);
    },
  );

  test('disposed state ignores late login results', () async {
    final other = AuthState(service: service);
    final pending = Completer<UserProfile>();
    service.onLogin = () => pending.future;
    final operation = other.login(identifier: 'testName', password: 'password');
    other.dispose();
    pending.complete(testProfile);
    expect(await operation, isFalse);
    expect(other.user, isNull);
  });

  test(
    'updateTheme applies locally first, then persists on the account',
    () async {
      await login();
      expect(auth.user?.theme, 'dark');
      final pending = Completer<void>();
      service.onUpdateTheme = (_) => pending.future;
      final operation = auth.updateTheme('light');
      // Applied immediately, before the account write resolves — so every
      // themed screen updates without waiting on the network.
      expect(auth.user?.theme, 'light');
      pending.complete();
      expect(await operation, isTrue);
      expect(service.lastTheme, 'light');
      expect(auth.user?.theme, 'light');
    },
  );

  test(
    'updateTheme reverts the local choice if the account write fails',
    () async {
      await login();
      service.onUpdateTheme = (_) async =>
          throw const AuthServiceException(AuthErrorCode.networkError);
      final result = await auth.updateTheme('light');
      expect(result, isFalse);
      expect(auth.user?.theme, 'dark');
    },
  );

  test('updateTheme is a no-op while signed out', () async {
    expect(await auth.updateTheme('light'), isFalse);
    expect(service.updateThemeCalls, 0);
  });
}
