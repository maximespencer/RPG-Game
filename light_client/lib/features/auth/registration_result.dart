import 'auth_service_exception.dart';
import 'user_profile.dart';

/// The account and its offline profile were created. Login is a separate step.
class RegistrationResult {
  const RegistrationResult({required this.profile, this.cleanupCode});

  final UserProfile profile;

  /// Remote sign-out failed after successful creation. Do not register again:
  /// the account already exists and the SDK has cleared its local session.
  final AuthErrorCode? cleanupCode;
}
