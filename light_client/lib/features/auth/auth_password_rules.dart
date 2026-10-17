import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import 'auth_visuals.dart';
import 'registration_rules.dart';

class AuthPasswordRules extends StatelessWidget {
  const AuthPasswordRules({required this.password, super.key});
  final String password;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    // The card behind this (auth pages, and AccountPage's own glass panel)
    // stays dark-toned in both app themes, so plain white reads reliably
    // here regardless of theme — no need to darken for light mode.
    const metColor = AuthVisuals.green;
    const unmetColor = Colors.white70;
    // Same five requirements as the heavy client. Whitespace has no line: the
    // field never accepts any (RegistrationRules.noWhitespaceInput).
    final requirements = [
      (password.length >= 8 && password.length <= 72, l10n.passwordRuleLength),
      (RegExp(r'[A-Z]').hasMatch(password), l10n.passwordRuleUppercase),
      (RegExp(r'[a-z]').hasMatch(password), l10n.passwordRuleLowercase),
      (RegExp(r'[0-9]').hasMatch(password), l10n.passwordRuleDigit),
      (
        RegistrationRules.hasSpecialCharacter(password),
        l10n.passwordRuleSpecial,
      ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (met, label) in requirements)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 3),
            child: Semantics(
              label:
                  '$label : ${met ? l10n.passwordRuleMet : l10n.passwordRuleUnmet}',
              excludeSemantics: true,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    met ? Icons.check : Icons.close,
                    size: 16,
                    color: met ? metColor : unmetColor,
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        color: met ? metColor : unmetColor,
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
