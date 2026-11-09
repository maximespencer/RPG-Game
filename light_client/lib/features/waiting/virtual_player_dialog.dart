import 'package:flutter/material.dart';

import '../../shared/theme/app_palette.dart';

import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';
import 'waiting_room_service.dart';

/// The heavy client's virtual-player popup: pick a profile, then Sauvegarder.
/// A tap outside (or Back) closes it without a bot: null.
Future<BotProfile?> showVirtualPlayerForm(BuildContext context) {
  return showDialog<BotProfile>(
    context: context,
    // The popup's backdrop.
    barrierColor: const Color(0x66000000),
    builder: (_) => const _VirtualPlayerForm(),
  );
}

class _VirtualPlayerForm extends StatefulWidget {
  const _VirtualPlayerForm();

  @override
  State<_VirtualPlayerForm> createState() => _VirtualPlayerFormState();
}

class _VirtualPlayerFormState extends State<_VirtualPlayerForm> {
  BotProfile? _selected;

  List<BoxShadow> get _shadow => [
    BoxShadow(
      color: AppPalette.of(context).isOrbital
          ? AppPalette.of(context).shadow
          : Colors.black,
      offset: Offset(3, 3),
    ),
  ];
  List<BoxShadow> get _pressedShadow => [
    BoxShadow(
      color: AppPalette.of(context).isOrbital
          ? AppPalette.of(context).shadow
          : Colors.black,
      offset: Offset(1.5, 1.5),
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Dialog(
      backgroundColor: Colors.transparent,
      // The heavy popup is 400px wide.
      child: Container(
        constraints: const BoxConstraints(maxWidth: 400),
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).surface
              : AppTheme.lightBlue,
          border: Border.all(color: AppPalette.of(context).outline, width: 3),
          boxShadow: [
            BoxShadow(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).shadow
                  : Color.lerp(AppTheme.lightBlue, Colors.black, 0.35)!,
              offset: const Offset(9, 9),
            ),
          ],
        ),
        child: DefaultTextStyle(
          style: GoogleFonts.spaceMono(color: Colors.black, fontSize: 16),
          textAlign: TextAlign.center,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                l10n.virtualPlayerTitle,
                style: GoogleFonts.pressStart2p(
                  color: Colors.black,
                  fontSize: 20,
                ),
              ),
              const SizedBox(height: 16),
              Text(l10n.chooseProfileLabel),
              const SizedBox(height: 24),
              Wrap(
                alignment: WrapAlignment.spaceAround,
                spacing: 32,
                runSpacing: 16,
                children: [
                  for (final profile in BotProfile.values)
                    _button(
                      switch (profile) {
                        BotProfile.aggressive => l10n.botProfileAggressive,
                        BotProfile.defensive => l10n.botProfileDefensive,
                      },
                      color: _selected == profile
                          ? AppPalette.of(context).primary
                          : AppTheme.white,
                      pressed: _selected == profile,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 20,
                        vertical: 10,
                      ),
                      onPressed: () => setState(() => _selected = profile),
                    ),
                ],
              ),
              const SizedBox(height: 32),
              _button(
                l10n.saveVirtualPlayerButton,
                color: AppTheme.white,
                padding: const EdgeInsets.symmetric(
                  horizontal: 30,
                  vertical: 10,
                ),
                onPressed: _selected == null
                    ? null
                    : () => Navigator.of(context).pop(_selected),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _button(
    String label, {
    required Color color,
    required EdgeInsets padding,
    required VoidCallback? onPressed,
    bool pressed = false,
  }) {
    final enabled = onPressed != null;
    return Opacity(
      opacity: enabled ? 1 : 0.7,
      child: Container(
        decoration: BoxDecoration(
          boxShadow: pressed ? _pressedShadow : _shadow,
        ),
        transform: pressed
            ? Matrix4.translationValues(1.5, 1.5, 0)
            : Matrix4.identity(),
        child: OutlinedButton(
          onPressed: onPressed,
          style: OutlinedButton.styleFrom(
            foregroundColor:
                AppPalette.of(context).isOrbital &&
                    color == AppPalette.of(context).primary
                ? Colors.white
                : Colors.black,
            backgroundColor: color,
            disabledBackgroundColor: Colors.grey,
            disabledForegroundColor: Colors.black,
            side: BorderSide(color: AppPalette.of(context).outline, width: 3),
            shape: const RoundedRectangleBorder(),
            padding: padding,
            textStyle: GoogleFonts.spaceMono(
              fontSize: 16,
              fontWeight: FontWeight.w700,
            ),
          ),
          child: Text(label),
        ),
      ),
    );
  }
}
