import 'auth_service_exception.dart';

/// Mirrors the heavy client's signup form, without trimming submitted values.
abstract final class RegistrationRules {
  static final avatars = List<String>.unmodifiable(
    List.generate(12, (index) => 'assets/images/avatar${index + 1}.webp'),
  );

  static bool isEmailValid(String email) =>
      email.isNotEmpty &&
      email.length <= 254 &&
      RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$').hasMatch(email);

  static bool isUsernameValid(String username) =>
      username.length >= 3 && username.length <= 15;

  static bool isPasswordValid(String password) =>
      password.length >= 8 &&
      password.length <= 72 &&
      RegExp(r'[A-Z]').hasMatch(password) &&
      RegExp(r'[a-z]').hasMatch(password) &&
      RegExp(r'[0-9]').hasMatch(password) &&
      RegExp(r'[^A-Za-z0-9]').hasMatch(password);

  static void validate({
    required String email,
    required String username,
    required String password,
    required String passwordConfirmation,
    required String avatar,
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
    if (!avatars.contains(avatar)) {
      throw const AuthServiceException(AuthErrorCode.invalidAvatar);
    }
  }
}
