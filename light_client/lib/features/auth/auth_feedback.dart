import 'package:flutter/material.dart';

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
    } else if (auth.hasLoggedOutNotice) {
      auth.consumeLoggedOutNotice();
      _open('Vous avez été déconnecté.', PixelAlertType.success, () {});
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
    WidgetsBinding.instance.addPostFrameCallback((_) => _showPendingAlert());
    if (!auth.isBusy) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Center(child: CircularProgressIndicator()),
        const SizedBox(height: 12),
        Text(
          auth.isSigningOut
              ? 'Déconnexion en cours…'
              : auth.isRegistering
              ? 'Création du compte en cours…'
              : 'Connexion en cours…',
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
    final message = switch (error.code) {
      AuthErrorCode.sessionInterrupted =>
        'Session interrompue. Reconnectez-vous lorsque le réseau est disponible. '
            'La libération du compte peut prendre environ 50 secondes.',
      AuthErrorCode.sessionRevoked =>
        'Votre session a été reprise sur un autre appareil.',
      AuthErrorCode.sessionExpired =>
        'Votre session a expiré. Veuillez vous reconnecter.',
      AuthErrorCode.invalidCredentials =>
        'Pseudonyme, courriel ou mot de passe incorrect.',
      AuthErrorCode.alreadyLoggedIn =>
        'Ce compte est déjà connecté sur un autre appareil. Déconnectez-le avant de continuer.',
      AuthErrorCode.emailNotConfirmed =>
        'Confirmez votre courriel avant de vous connecter.',
      AuthErrorCode.profileUnavailable =>
        'Le profil de ce compte est indisponible.',
      AuthErrorCode.networkError =>
        'Impossible de joindre le service. Vérifiez votre connexion.',
      AuthErrorCode.invalidEmail => 'Le courriel est invalide.',
      AuthErrorCode.invalidUsername =>
        'Le pseudonyme doit contenir de 3 à 15 caractères.',
      AuthErrorCode.invalidPassword =>
        'Le mot de passe ne respecte pas les règles demandées.',
      AuthErrorCode.passwordMismatch =>
        'Les mots de passe ne correspondent pas.',
      AuthErrorCode.invalidAvatar => 'Choisissez un avatar.',
      AuthErrorCode.emailAlreadyUsed => 'Ce courriel est déjà utilisé.',
      AuthErrorCode.usernameAlreadyUsed => 'Ce pseudonyme est déjà utilisé.',
      AuthErrorCode.profileCreationFailed => 'Le profil n’a pas pu être créé.',
      AuthErrorCode.avatarUploadFailed => 'La photo n’a pas pu être envoyée.',
      _ => 'L’opération n’a pas pu être terminée. Veuillez réessayer.',
    };
    if (error is RegistrationException && error.accountMayExist) {
      return '$message Un compte incomplet peut subsister. Contactez l’équipe avant de réessayer l’inscription.';
    }
    return error.cleanupCode == null
        ? message
        : '$message La fermeture de la session n’a pas pu être confirmée.';
  }
}
