import 'package:flutter/material.dart';

import '../../shared/theme/app_palette.dart';

import '../../l10n/generated/app_localizations.dart';
import '../auth/auth_visuals.dart';

/// The heavy client's type-to-confirm destructive dialog: returns true only
/// once the user has typed the confirmation keyword and pressed through.
Future<bool> showDeleteAccountDialog(BuildContext context) async {
  return await showDialog<bool>(
        context: context,
        builder: (context) => const _DeleteAccountDialog(),
      ) ??
      false;
}

class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog();

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  final _typed = TextEditingController();

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final keyword = l10n.deleteConfirmKeyword;
    final palette = AppPalette.of(context);
    return Theme(
      data: palette.isOrbital ? Theme.of(context) : AuthVisuals.theme(context),
      child: AnimatedBuilder(
        animation: _typed,
        builder: (context, _) {
          final matches =
              _typed.text.trim().toUpperCase() == keyword.toUpperCase();
          return Dialog(
            backgroundColor: palette.isOrbital
                ? palette.surface
                : const Color(0xF2141428),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(15),
              side: BorderSide(
                color: palette.isOrbital
                    ? palette.outline
                    : const Color(0x66636463),
                width: 2,
              ),
            ),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: 420,
                maxHeight: MediaQuery.sizeOf(context).height * 0.85,
              ),
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      l10n.deleteAccountDialogTitle,
                      textAlign: TextAlign.center,
                      style: AuthVisuals.heading.copyWith(
                        fontSize: 16,
                        color: palette.isOrbital ? palette.onBackground : null,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text.rich(
                      TextSpan(
                        style: TextStyle(
                          color: palette.isOrbital
                              ? palette.onBackground
                              : Colors.white,
                        ),
                        children: [
                          TextSpan(text: l10n.deleteAccountWarningPrefix),
                          TextSpan(
                            text: l10n.deleteAccountWarningIrreversible,
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          TextSpan(text: l10n.deleteAccountWarningSuffix),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      '${l10n.deleteConfirmInstructions} $keyword '
                      '${l10n.deleteConfirmInstructionsSuffix}',
                      style: TextStyle(
                        color: palette.isOrbital
                            ? palette.onBackgroundMuted
                            : AuthVisuals.gray,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      key: const ValueKey('delete-account-confirm-field'),
                      controller: _typed,
                      style: AuthVisuals.input.copyWith(
                        color: palette.isOrbital ? palette.onBackground : null,
                      ),
                      autocorrect: false,
                      textCapitalization: TextCapitalization.characters,
                      decoration: InputDecoration(hintText: keyword),
                      onSubmitted: (_) {
                        if (matches) Navigator.of(context).pop(true);
                      },
                    ),
                    const SizedBox(height: 20),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            key: const ValueKey('delete-account-cancel'),
                            onPressed: () => Navigator.of(context).pop(false),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: palette.isOrbital
                                  ? palette.onBackground
                                  : Colors.white,
                              side: const BorderSide(
                                color: Color(0x66636463),
                                width: 2,
                              ),
                            ),
                            child: Text(l10n.cancelButton),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: OutlinedButton(
                            key: const ValueKey('delete-account-confirm'),
                            onPressed: matches
                                ? () => Navigator.of(context).pop(true)
                                : null,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: Colors.white,
                              backgroundColor: AuthVisuals.pink,
                              disabledBackgroundColor: const Color(0x33F72585),
                              side: const BorderSide(
                                color: Color(0x66636463),
                                width: 2,
                              ),
                            ),
                            child: Text(l10n.deletePermanentlyButton),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
