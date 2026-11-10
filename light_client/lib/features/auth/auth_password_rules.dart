import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import 'auth_visuals.dart';
import 'registration_rules.dart';

class AuthPasswordRules extends StatelessWidget {
  const AuthPasswordRules({required this.password, super.key});
  final String password;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    // Match the heavy client's password-rule colors on orbital panels.
    final metColor = palette.isOrbital
        ? const Color(0xFF176451)
        : AuthVisuals.green;
    final unmetColor = palette.isOrbital
        ? palette.onBackground
        : palette.onBackgroundMuted;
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
                        fontSize: palette.isOrbital ? 14 : 12,
                        fontWeight: palette.isOrbital
                            ? FontWeight.w500
                            : FontWeight.normal,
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
