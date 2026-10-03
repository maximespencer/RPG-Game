import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_service.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/auth/registration_result.dart';

const testProfile = UserProfile(
  id: 'test-user-id',
  username: 'testName',
  avatar: 'assets/images/avatar1.webp',
  isOnline: true,
);

/// State/navigation fake. Real SDK behavior is covered by auth_service_test.
class FakeAuthService implements AuthService {
  @override
  String? accessToken;
  final events = StreamController<void>.broadcast(sync: true);
  @override
  Stream<AuthErrorCode> get interruptions => const Stream.empty();
  Future<UserProfile> Function()? onLogin;
  Future<void> Function()? onLogout;
  Future<RegistrationResult> Function()? onRegister;
  Future<bool> Function(String)? onEmailCheck;
  Future<bool> Function(String)? onUsernameCheck;
  int registerCalls = 0;
  Map<String, Object?>? registrationFields;
  int loginCalls = 0;
  int logoutCalls = 0;
  String? lastIdentifier;
  String? lastPassword;

  @override
  Stream<void> get signedOut => events.stream;

  @override
  Future<bool> checkEmailAvailable(String email) async =>
      onEmailCheck == null ? true : await onEmailCheck!(email);

  @override
  Future<bool> checkUsernameAvailable(String username) async =>
      onUsernameCheck == null ? true : await onUsernameCheck!(username);

  @override
  Future<RegistrationResult> register({
    required String email,
    required String username,
    required String password,
    required String passwordConfirmation,
    required AvatarSelection avatar,
  }) async {
    registerCalls++;
    registrationFields = {
      'email': email,
      'username': username,
      'password': password,
      'passwordConfirmation': passwordConfirmation,
      'avatar': avatar,
    };
    return onRegister != null
        ? await onRegister!()
        : const RegistrationResult(
            profile: UserProfile(
              id: 'test-user-id',
              username: 'testName',
              avatar: 'assets/images/avatar1.webp',
              isOnline: false,
            ),
          );
  }

  @override
  Future<UserProfile> login({
    required String identifier,
    required String password,
  }) async {
    loginCalls++;
    lastIdentifier = identifier;
    lastPassword = password;
    return onLogin != null ? await onLogin!() : testProfile;
  }

  @override
  Future<void> logout() async {
    logoutCalls++;
    if (onLogout != null) await onLogout!();
    events.add(null);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
