import 'package:flutter/material.dart';

import 'auth_visuals.dart';
import 'registration_rules.dart';

class AuthPasswordRules extends StatelessWidget {
  const AuthPasswordRules({required this.password, super.key});
  final String password;

  @override
  Widget build(BuildContext context) {
    // Same five requirements as the heavy client. Whitespace has no line: the
    // field never accepts any (RegistrationRules.noWhitespaceInput).
    final requirements = [
      (password.length >= 8 && password.length <= 72, '8 à 72 caractères'),
      (RegExp(r'[A-Z]').hasMatch(password), 'Une lettre majuscule (A-Z)'),
      (RegExp(r'[a-z]').hasMatch(password), 'Une lettre minuscule (a-z)'),
      (RegExp(r'[0-9]').hasMatch(password), 'Un chiffre (0-9)'),
      (
        RegistrationRules.hasSpecialCharacter(password),
        'Un caractère spécial (!@\$...)',
      ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (met, label) in requirements)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 3),
            child: Semantics(
              label: '$label : ${met ? 'respecté' : 'non respecté'}',
              excludeSemantics: true,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    met ? Icons.check : Icons.close,
                    size: 16,
                    color: met ? AuthVisuals.green : AuthVisuals.gray,
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        color: met ? AuthVisuals.green : AuthVisuals.gray,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
