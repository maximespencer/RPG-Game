import 'dart:async';
import 'dart:typed_data';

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

  test('updateTutorialProgress applies locally first, then persists', () async {
    await login();
    final pending = Completer<void>();
    service.onUpdateTutorialProgress = (_, _) => pending.future;
    final operation = auth.updateTutorialProgress(
      step: 'shop',
      completed: false,
    );
    expect(auth.user?.tutorialStep, 'shop');
    pending.complete();
    expect(await operation, isTrue);
    expect(service.lastTutorialStep, 'shop');
    expect(service.lastTutorialCompleted, isFalse);
  });

  test(
    'updateTutorialProgress keeps the local step when the write fails',
    () async {
      await login();
      service.onUpdateTutorialProgress = (_, _) async =>
          throw const AuthServiceException(AuthErrorCode.networkError);
      expect(
        await auth.updateTutorialProgress(step: 'chat', completed: false),
        isFalse,
      );
      // Unlike theme, no revert: the tutorial keeps the player on their step
      // and the next save carries it again.
      expect(auth.user?.tutorialStep, 'chat');
    },
  );

  test('updateTutorialProgress is a no-op while signed out', () async {
    expect(
      await auth.updateTutorialProgress(step: 'home', completed: false),
      isFalse,
    );
    expect(service.updateTutorialProgressCalls, 0);
  });

  test(
    'updateUsername applies locally first, then persists on the account',
    () async {
      await login();
      final pending = Completer<void>();
      service.onUpdateUsername = (_) => pending.future;
      final operation = auth.updateUsername('newName');
      expect(auth.user?.username, 'newName');
      pending.complete();
      expect(await operation, isTrue);
      expect(service.lastUsername, 'newName');
      expect(auth.user?.username, 'newName');
    },
  );

  test(
    'updateUsername reverts the local choice if the account write fails',
    () async {
      await login();
      service.onUpdateUsername = (_) async =>
          throw const AuthServiceException(AuthErrorCode.usernameAlreadyUsed);
      final result = await auth.updateUsername('newName');
      expect(result, isFalse);
      expect(auth.user?.username, testProfile.username);
    },
  );

  test('updateUsername is a no-op while signed out', () async {
    expect(await auth.updateUsername('newName'), isFalse);
    expect(service.updateUsernameCalls, 0);
  });

  test(
    'updateAvatar (predefined) applies the account result on success',
    () async {
      await login();
      service.onUpdateAvatarPredefined = (path) async =>
          (avatar: path, customAvatarPath: null, customAvatarUrl: null);
      final result = await auth.updateAvatar(
        const PredefinedAvatar('assets/images/avatar2.webp'),
      );
      expect(result, isTrue);
      expect(auth.user?.avatar, 'assets/images/avatar2.webp');
      expect(auth.user?.customAvatarPath, isNull);
      expect(auth.user?.customAvatarUrl, isNull);
    },
  );

  test(
    'updateAvatar (uploaded) applies the returned custom avatar on success',
    () async {
      await login();
      service.onUpdateAvatarUploaded = (_) async => (
        avatar: null,
        customAvatarPath: 'test-user-id/avatar-123.jpg',
        customAvatarUrl: 'https://storage.example.test/avatar-123.jpg',
      );
      final result = await auth.updateAvatar(
        CapturedAvatar(Uint8List.fromList([1, 2, 3])),
      );
      expect(result, isTrue);
      expect(auth.user?.customAvatarPath, 'test-user-id/avatar-123.jpg');
      expect(
        auth.user?.customAvatarUrl,
        'https://storage.example.test/avatar-123.jpg',
      );
    },
  );

  test('updateAvatar leaves the profile untouched on failure', () async {
    await login();
    service.onUpdateAvatarPredefined = (_) async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    final previous = auth.user;
    final result = await auth.updateAvatar(
      const PredefinedAvatar('assets/images/avatar2.webp'),
    );
    expect(result, isFalse);
    expect(auth.user, same(previous));
  });

  test('updateAvatar is a no-op while signed out', () async {
    expect(
      await auth.updateAvatar(
        const PredefinedAvatar('assets/images/avatar2.webp'),
      ),
      isFalse,
    );
    expect(service.updateAvatarCalls, 0);
  });

  test('updatePassword persists the new password on success', () async {
    await login();
    final result = await auth.updatePassword('NewPassword123!');
    expect(result, isTrue);
    expect(service.lastNewPassword, 'NewPassword123!');
  });

  test(
    'updatePassword surfaces failure without touching the profile',
    () async {
      await login();
      service.onUpdatePassword = (_) async =>
          throw const AuthServiceException(AuthErrorCode.networkError);
      final previous = auth.user;
      final result = await auth.updatePassword('NewPassword123!');
      expect(result, isFalse);
      expect(auth.user, same(previous));
    },
  );

  test('updatePassword is a no-op while signed out', () async {
    expect(await auth.updatePassword('NewPassword123!'), isFalse);
    expect(service.updatePasswordCalls, 0);
  });

  test(
    'deleteAccount revokes access and raises the account-deleted notice',
    () async {
      await login();
      final result = await auth.deleteAccount();
      expect(result, isTrue);
      expect(service.deleteAccountCalls, 1);
      expect(auth.isAuthenticated, isFalse);
      expect(auth.user, isNull);
      expect(auth.hasAccountDeletedNotice, isTrue);
      auth.consumeAccountDeletedNotice();
      expect(auth.hasAccountDeletedNotice, isFalse);
    },
  );

  test('deleteAccount does not surface a sessionExpired error from its own internal signOut', () async {
    // AuthService.deleteAccount() fires the same `signedOut` stream that
    // AuthState's constructor already listens to (regression guard for the
    // _isDeletingAccount race: without it, this would set auth.error to
    // sessionExpired instead of completing as a clean deletion).
    await login();
    final result = await auth.deleteAccount();
    expect(result, isTrue);
    expect(auth.error, isNull);
  });

  test('deleteAccount still says "account deleted" when the ended lease is reported as revoked (#122)', () async {
    addTearDown(service.interruptionEvents.close);
    await login();
    // Deleting the profile ends its session lease: the server reports it
    // while the deletion is still running.
    service.onDeleteAccount = () async =>
        service.interruptionEvents.add(AuthErrorCode.sessionRevoked);

    final result = await auth.deleteAccount();

    expect(result, isTrue);
    expect(auth.error, isNull);
    expect(auth.hasAccountDeletedNotice, isTrue);
  });

  test('deleteAccount surfaces the failure and keeps the session', () async {
    await login();
    service.onDeleteAccount = () async =>
        throw const AuthServiceException(AuthErrorCode.networkError);
    final result = await auth.deleteAccount();
    expect(result, isFalse);
    expect(auth.error?.code, AuthErrorCode.networkError);
    expect(auth.isAuthenticated, isTrue);
    expect(auth.hasAccountDeletedNotice, isFalse);
  });

  test('deleteAccount is a no-op while signed out', () async {
    expect(await auth.deleteAccount(), isFalse);
    expect(service.deleteAccountCalls, 0);
  });
}
