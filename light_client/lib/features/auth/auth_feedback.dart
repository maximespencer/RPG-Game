import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/widgets/pixel_dialog.dart';
import 'auth_scope.dart';
import 'auth_service_exception.dart';

/// Shows auth progress inline and auth outcomes as modals, like the heavy
/// client: errors, an interrupted session, and a completed logout.
/// Also displayed on the entry page, where sessions end.
class AuthFeedback extends StatefulWidget {
  const AuthFeedback({super.key});

  @override
  State<AuthFeedback> createState() => _AuthFeedbackState();
}

class _AuthFeedbackState extends State<AuthFeedback> {
  AuthServiceException? _shownError;
  bool _alertOpen = false;

  void _showPendingAlert() {
    if (!mounted || _alertOpen) return;
    // The entry page stays mounted under login/signup; only the visible page
    // may announce, or the alert would open twice.
    if (!(ModalRoute.of(context)?.isCurrent ?? true)) return;
    final auth = AuthScope.of(context);
    if (auth.isBusy) return;
    final error = auth.error;
    if (error != null && !identical(error, _shownError)) {
      _shownError = error;
      _open(
        _message(error),
        _isSessionEnd(error.code)
            ? PixelAlertType.warning
            : PixelAlertType.error,
        () {
          auth.clearError();
          // Errors are often const: the same failure twice is one instance.
          if (auth.error == null) _shownError = null;
        },
      );
    } else if (auth.hasAccountDeletedNotice) {
      auth.consumeAccountDeletedNotice();
      _open(
        AppLocalizations.of(context).accountDeletedMessage,
        PixelAlertType.success,
        () {},
      );
    } else if (auth.hasLoggedOutNotice) {
      auth.consumeLoggedOutNotice();
      _open(
        AppLocalizations.of(context).loggedOutMessage,
        PixelAlertType.success,
        () {},
      );
    }
  }

  Future<void> _open(
    String message,
    PixelAlertType type,
    VoidCallback onClosed,
  ) async {
    _alertOpen = true;
    await showPixelAlert(context, message: message, type: type);
    _alertOpen = false;
    if (!mounted) return;
    onClosed();
    _showPendingAlert();
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final l10n = AppLocalizations.of(context);
    WidgetsBinding.instance.addPostFrameCallback((_) => _showPendingAlert());
    if (!auth.isBusy) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Center(child: CircularProgressIndicator()),
        const SizedBox(height: 12),
        Text(
          auth.isSigningOut
              ? l10n.signingOutProgress
              : auth.isRegistering
              ? l10n.registeringProgress
              : l10n.loggingInProgress,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 16),
      ],
    );
  }

  static bool _isSessionEnd(AuthErrorCode code) =>
      code == AuthErrorCode.sessionInterrupted ||
      code == AuthErrorCode.sessionRevoked ||
      code == AuthErrorCode.sessionExpired;

  String _message(AuthServiceException error) {
    final l10n = AppLocalizations.of(context);
    final message = switch (error.code) {
      AuthErrorCode.sessionInterrupted => l10n.errorSessionInterrupted,
      AuthErrorCode.sessionRevoked => l10n.errorSessionRevoked,
      AuthErrorCode.sessionExpired => l10n.errorSessionExpired,
      AuthErrorCode.invalidCredentials => l10n.errorInvalidCredentials,
      AuthErrorCode.alreadyLoggedIn => l10n.errorAlreadyLoggedIn,
      AuthErrorCode.emailNotConfirmed => l10n.errorEmailNotConfirmed,
      AuthErrorCode.profileUnavailable => l10n.errorProfileUnavailable,
      AuthErrorCode.networkError => l10n.errorNetworkError,
      AuthErrorCode.invalidEmail => l10n.errorInvalidEmail,
      AuthErrorCode.invalidUsername => l10n.errorInvalidUsername,
      AuthErrorCode.invalidPassword => l10n.errorInvalidPassword,
      AuthErrorCode.passwordMismatch => l10n.errorPasswordMismatch,
      AuthErrorCode.invalidAvatar => l10n.errorInvalidAvatar,
      AuthErrorCode.emailAlreadyUsed => l10n.errorEmailAlreadyUsed,
      AuthErrorCode.usernameAlreadyUsed => l10n.errorUsernameAlreadyUsed,
      AuthErrorCode.profileCreationFailed => l10n.errorProfileCreationFailed,
      AuthErrorCode.avatarUploadFailed => l10n.errorAvatarUploadFailed,
      _ => l10n.errorGeneric,
    };
    if (error is RegistrationException && error.accountMayExist) {
      return '$message${l10n.accountMayExistSuffix}';
    }
    return error.cleanupCode == null
        ? message
        : '$message${l10n.cleanupFailedSuffix}';
  }
}
