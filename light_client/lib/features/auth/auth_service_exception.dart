enum AuthErrorCode {
  invalidCredentials,
  alreadyLoggedIn,
  emailNotConfirmed,
  networkError,
  sessionInterrupted,
  sessionRevoked,
  sessionExpired,
  serverError,
  profileUnavailable,
  operationInProgress,
  invalidEmail,
  invalidUsername,
  invalidPassword,
  passwordMismatch,
  invalidAvatar,
  emailAlreadyUsed,
  usernameAlreadyUsed,
  profileCreationFailed,
  avatarUploadFailed,
}

/// Domain errors; presentation and translated messages belong to the UI.
class AuthServiceException implements Exception {
  const AuthServiceException(this.code, {this.cleanupCode});

  final AuthErrorCode code;

  /// An operation failed and closing its temporary session also failed.
  /// The original error remains in [code], without hiding the cleanup failure.
  final AuthErrorCode? cleanupCode;

  @override
  String toString() =>
      'AuthServiceException(${code.name}, cleanup: ${cleanupCode?.name})';
}

/// Registration's network workflow failed; creation may need compensation.
class RegistrationException extends AuthServiceException {
  const RegistrationException(
    super.code, {
    required this.accountMayExist,
    this.rollbackCode,
    super.cleanupCode,
  });

  /// True when creation was ambiguous or the account could not be removed.
  /// The UI must not present this as a clean failure inviting a blind retry.
  final bool accountMayExist;

  /// Failure of the server's account deletion, distinct from local sign-out.
  final AuthErrorCode? rollbackCode;
}
