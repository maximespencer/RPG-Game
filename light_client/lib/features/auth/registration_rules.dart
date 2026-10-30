import 'package:flutter/services.dart';

import 'auth_service_exception.dart';
import 'avatar_selection.dart';

/// Mirrors the heavy client's signup form, without trimming submitted values.
abstract final class RegistrationRules {
  /// Profile avatars 13 to 16 are sold in the boutique (see
  /// `exclusiveProfileAvatars`).
  static const avatarCount = 16;

  /// Account avatars (3.4.1.1), never a playable character (3.4.1.2). Same
  /// values as `ProfileAvatarEnum` in `common/`, and bundled under that path.
  static final avatars = List<String>.unmodifiable(
    List.generate(
      avatarCount,
      (index) => 'assets/profile-avatars/profile${index + 1}.webp',
    ),
  );

  static bool isEmailValid(String email) =>
      email.isNotEmpty &&
      email.length <= 254 &&
      RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$').hasMatch(email);

  /// No whitespace anywhere, like the heavy client.
  static bool isUsernameValid(String username) =>
      username.length >= 3 &&
      username.length <= 15 &&
      !_whitespace.hasMatch(username);

  /// Passwords may not contain whitespace either.
  static bool isPasswordValid(String password) =>
      password.length >= 8 &&
      password.length <= 72 &&
      RegExp(r'[A-Z]').hasMatch(password) &&
      RegExp(r'[a-z]').hasMatch(password) &&
      RegExp(r'[0-9]').hasMatch(password) &&
      hasSpecialCharacter(password) &&
      !_whitespace.hasMatch(password);

  /// A space is not a special character: passwords refuse it outright.
  static bool hasSpecialCharacter(String password) =>
      RegExp(r'[^A-Za-z0-9\s]').hasMatch(password);

  static final _whitespace = RegExp(r'\s');

  /// For every email, username and password field: a space, typed or pasted,
  /// never lands. The validators above still refuse one that arrives otherwise.
  static final noWhitespaceInput = <TextInputFormatter>[
    FilteringTextInputFormatter.deny(_whitespace),
  ];

  static void validate({
    required String email,
    required String username,
    required String password,
    required String passwordConfirmation,
    required AvatarSelection avatar,
  }) {
    if (!isEmailValid(email)) {
      throw const AuthServiceException(AuthErrorCode.invalidEmail);
    }
    if (!isUsernameValid(username)) {
      throw const AuthServiceException(AuthErrorCode.invalidUsername);
    }
    if (!isPasswordValid(password)) {
      throw const AuthServiceException(AuthErrorCode.invalidPassword);
    }
    if (passwordConfirmation != password) {
      throw const AuthServiceException(AuthErrorCode.passwordMismatch);
    }
    final invalid = switch (avatar) {
      PredefinedAvatar(:final path) => !avatars.contains(path),
      CapturedAvatar(:final bytes) => bytes.isEmpty,
    };
    if (invalid) {
      throw const AuthServiceException(AuthErrorCode.invalidAvatar);
    }
  }
}
