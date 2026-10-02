import 'package:flutter/material.dart';

import 'auth_scope.dart';
import 'auth_service_exception.dart';

/// Also displayed on the entry page after a failed remote logout.
class AuthFeedback extends StatelessWidget {
  const AuthFeedback({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (auth.error case final error?) ...[
          Semantics(
            liveRegion: true,
            child: Text(
              _message(error),
              key: const ValueKey('auth-error'),
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
          const SizedBox(height: 16),
        ],
        if (auth.isBusy) ...[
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
      ],
    );
  }

  String _message(AuthServiceException error) {
    final message = switch (error.code) {
      AuthErrorCode.sessionInterrupted =>
        'Session interrompue. Reconnectez-vous lorsque le réseau est disponible. '
            'La libération du compte peut prendre environ 50 secondes.',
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
      AuthErrorCode.avatarUploadFailed =>
        'La photo n’a pas pu être envoyée.',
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
