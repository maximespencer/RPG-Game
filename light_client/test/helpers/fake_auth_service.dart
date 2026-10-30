import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_application_1/features/auth/auth_service.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/auth/registration_result.dart';

// These accounts have already seen the tutorial, so login lands on home;
// tutorial_auto_show_test.dart covers first logins.
const testProfile = UserProfile(
  id: 'test-user-id',
  username: 'testName',
  avatar: 'assets/profile-avatars/profile1.webp',
  isOnline: true,
  tutorialCompleted: true,
);

/// State/navigation fake. Real SDK behavior is covered by auth_service_test.
class FakeAuthService implements AuthService {
  @override
  String? accessToken;
  final events = StreamController<void>.broadcast(sync: true);

  /// What the session presence would report (revoked, expired...).
  final interruptionEvents = StreamController<AuthErrorCode>.broadcast(
    sync: true,
  );
  @override
  Stream<AuthErrorCode> get interruptions => interruptionEvents.stream;
  Future<UserProfile> Function()? onLogin;
  Future<void> Function()? onLogout;
  Future<RegistrationResult> Function()? onRegister;
  Future<bool> Function(String)? onEmailCheck;
  Future<bool> Function(String)? onUsernameCheck;
  Future<void> Function(String)? onUpdateTheme;
  Future<void> Function(String)? onUpdateLanguage;
  Future<void> Function(String step, bool completed)? onUpdateTutorialProgress;
  Future<void> Function(String?)? onUpdateNameColor;
  Future<void> Function(String)? onUpdateUsername;
  Future<AvatarUpdateResult> Function(String)? onUpdateAvatarPredefined;
  Future<AvatarUpdateResult> Function(Uint8List)? onUpdateAvatarUploaded;
  Future<void> Function(String)? onUpdatePassword;
  Future<void> Function(String)? onUpdateEmail;
  Future<void> Function()? onDeleteAccount;
  int usernameCheckCalls = 0;
  int emailCheckCalls = 0;
  int registerCalls = 0;
  Map<String, Object?>? registrationFields;
  int loginCalls = 0;
  int logoutCalls = 0;
  int updateThemeCalls = 0;
  int updateLanguageCalls = 0;
  int updateTutorialProgressCalls = 0;
  int updateNameColorCalls = 0;
  String? lastNameColor;
  int updateUsernameCalls = 0;
  int updateAvatarCalls = 0;
  int updatePasswordCalls = 0;
  int updateEmailCalls = 0;
  int deleteAccountCalls = 0;
  String? lastIdentifier;
  String? lastPassword;
  String? lastTheme;
  String? lastLanguage;
  String? lastTutorialStep;
  bool? lastTutorialCompleted;
  String? lastUsername;
  String? lastNewPassword;
  String? lastNewEmail;
  String? lastPreviousCustomAvatarPath;

  @override
  Stream<void> get signedOut => events.stream;

  @override
  Future<bool> checkEmailAvailable(String email) async {
    emailCheckCalls++;
    return onEmailCheck == null ? true : await onEmailCheck!(email);
  }

  @override
  Future<bool> checkUsernameAvailable(String username) async {
    usernameCheckCalls++;
    return onUsernameCheck == null ? true : await onUsernameCheck!(username);
  }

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
              avatar: 'assets/profile-avatars/profile1.webp',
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
  Future<void> updateTheme(String theme) async {
    updateThemeCalls++;
    lastTheme = theme;
    if (onUpdateTheme != null) await onUpdateTheme!(theme);
  }

  @override
  Future<void> updateLanguage(String language) async {
    updateLanguageCalls++;
    lastLanguage = language;
    if (onUpdateLanguage != null) await onUpdateLanguage!(language);
  }

  @override
  Future<void> updateTutorialProgress({
    required String step,
    required bool completed,
  }) async {
    updateTutorialProgressCalls++;
    lastTutorialStep = step;
    lastTutorialCompleted = completed;
    if (onUpdateTutorialProgress != null) {
      await onUpdateTutorialProgress!(step, completed);
    }
  }

  @override
  Future<void> updateNameColor(String? nameColor) async {
    updateNameColorCalls++;
    lastNameColor = nameColor;
    if (onUpdateNameColor != null) await onUpdateNameColor!(nameColor);
  }

  @override
  Future<void> updateUsername(String username) async {
    updateUsernameCalls++;
    lastUsername = username;
    if (onUpdateUsername != null) await onUpdateUsername!(username);
  }

  @override
  Future<AvatarUpdateResult> updateAvatarPredefined(
    String avatarPath, {
    String? previousCustomAvatarPath,
  }) async {
    updateAvatarCalls++;
    lastPreviousCustomAvatarPath = previousCustomAvatarPath;
    return onUpdateAvatarPredefined != null
        ? await onUpdateAvatarPredefined!(avatarPath)
        : (avatar: avatarPath, customAvatarPath: null, customAvatarUrl: null);
  }

  @override
  Future<AvatarUpdateResult> updateAvatarUploaded(
    Uint8List bytes, {
    String? previousCustomAvatarPath,
  }) async {
    updateAvatarCalls++;
    lastPreviousCustomAvatarPath = previousCustomAvatarPath;
    return onUpdateAvatarUploaded != null
        ? await onUpdateAvatarUploaded!(bytes)
        : (
            avatar: null,
            customAvatarPath: 'test-user-id/avatar-uploaded.jpg',
            customAvatarUrl: 'https://storage.example.test/avatar-uploaded.jpg',
          );
  }

  @override
  Future<void> updatePassword(String newPassword) async {
    updatePasswordCalls++;
    lastNewPassword = newPassword;
    if (onUpdatePassword != null) await onUpdatePassword!(newPassword);
  }

  @override
  Future<void> updateEmail(String newEmail) async {
    updateEmailCalls++;
    lastNewEmail = newEmail;
    if (onUpdateEmail != null) await onUpdateEmail!(newEmail);
  }

  @override
  Future<void> deleteAccount() async {
    deleteAccountCalls++;
    if (onDeleteAccount != null) await onDeleteAccount!();
    events.add(null);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
