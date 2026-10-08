import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../theme/app_theme.dart';

Future<bool> showPixelConfirmation(
  BuildContext context, {
  required String message,
}) async {
  return await showDialog<bool>(
        context: context,
        builder: (dialogContext) => _PixelDialog(
          message: message,
          backgroundColor: AppTheme.lightBlue,
          textColor: Colors.black,
          actions: [
            _DialogAction(label: 'Annuler', color: Colors.white, result: false),
            _DialogAction(
              label: 'Confirmer',
              color: AppTheme.midBlue,
              result: true,
            ),
          ],
        ),
      ) ??
      false;
}

/// One of [options] (label → value), or null when cancelled.
Future<T?> showPixelChoice<T>(
  BuildContext context, {
  required String message,
  required Map<String, T> options,
}) {
  return showDialog<T>(
    context: context,
    builder: (dialogContext) => _PixelDialog(
      message: message,
      backgroundColor: AppTheme.lightBlue,
      textColor: Colors.black,
      actions: [
        const _DialogAction(label: 'Annuler', color: Colors.white),
        for (final option in options.entries)
          _DialogAction(
            label: option.key,
            color: AppTheme.midBlue,
            result: option.value,
          ),
      ],
    ),
  );
}

/// Same four variants as the heavy client's alert modal.
enum PixelAlertType {
  error(Color(0xFFFFD6D6), Color(0xFF7A0000), Color(0xFFFF4D4D), Colors.white),
  success(
    Color(0xFFD6FFD6),
    Color(0xFF007A00),
    Color(0xFF4DFF4D),
    Colors.black,
  ),
  warning(
    Color(0xFFFFF1C2),
    Color(0xFFA36A00),
    Color(0xFFFFD966),
    Color(0xFF5A3F00),
  ),
  info(Color(0xFFD9EAFF), Color(0xFF003366), Color(0xFF40FFC9), Colors.black);

  const PixelAlertType(
    this.background,
    this.text,
    this.button,
    this.buttonText,
  );

  final Color background;
  final Color text;
  final Color button;
  final Color buttonText;
}

Future<void> showPixelError(BuildContext context, {required String message}) =>
    showPixelAlert(context, message: message);

/// The heavy client's alert modal. [buttons] maps each label to the value the
/// dialog returns; without it there is a single OK. Like there, only that plain
/// OK can be dismissed (Back); a choice has to be answered.
Future<T?> showPixelAlert<T>(
  BuildContext context, {
  required String message,
  PixelAlertType type = PixelAlertType.error,
  Map<String, T>? buttons,
}) => Navigator.of(context, rootNavigator: true).push(
  pixelAlertRoute(context, message: message, type: type, buttons: buttons),
);

/// [showPixelAlert] as a route, for a page that may need to replace the alert
/// while it is open (the heavy modal shows one message per slot).
DialogRoute<T> pixelAlertRoute<T>(
  BuildContext context, {
  required String message,
  PixelAlertType type = PixelAlertType.error,
  Map<String, T>? buttons,
}) {
  return DialogRoute<T>(
    context: context,
    barrierDismissible: false,
    // The alert modal's overlay.
    barrierColor: const Color(0x80000000),
    themes: InheritedTheme.capture(
      from: context,
      to: Navigator.of(context, rootNavigator: true).context,
    ),
    builder: (dialogContext) => PopScope(
      canPop: buttons == null,
      child: _PixelDialog(
        message: message,
        backgroundColor: type.background,
        textColor: type.text,
        rounded: true,
        actions: [
          for (final button in (buttons ?? <String, T?>{'OK': null}).entries)
            _DialogAction(
              label: button.key,
              color: type.button,
              textColor: type.buttonText,
              result: button.value,
            ),
        ],
      ),
    ),
  );
}

class _PixelDialog extends StatelessWidget {
  const _PixelDialog({
    required this.message,
    required this.backgroundColor,
    required this.textColor,
    required this.actions,
    this.rounded = false,
  });

  final String message;
  final Color backgroundColor;
  final Color textColor;
  final List<_DialogAction> actions;
  final bool rounded;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.transparent,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          minWidth: rounded ? 300 : 0,
          maxWidth: rounded ? 500 : 550,
          minHeight: rounded ? 0 : 250,
        ),
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: backgroundColor,
            border: Border.all(color: Colors.black, width: 3),
            borderRadius: rounded ? BorderRadius.circular(12) : null,
            // A darker shade of the fill: a same-tint shadow read as a second,
            // stacked popup, and a black one vanished on the dark background.
            boxShadow: [
              BoxShadow(
                color: Color.lerp(backgroundColor, Colors.black, 0.35)!,
                offset: const Offset(9, 9),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                message,
                textAlign: TextAlign.center,
                style: _fontStyle(fontSize: rounded ? 19.2 : 22)
                    .copyWith(color: textColor, height: rounded ? 1.4 : null),
              ),
              const SizedBox(height: 34),
              if (rounded)
                // The alert modal's buttons: as wide as their label, centred.
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 16,
                  runSpacing: 16,
                  children: [
                    for (final action in actions) _alertButton(context, action),
                  ],
                )
              else
                Row(
                  children: [
                    for (var index = 0; index < actions.length; index++) ...[
                      if (index > 0) const SizedBox(width: 10),
                      Expanded(child: _actionButton(context, actions[index])),
                    ],
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _actionButton(BuildContext context, _DialogAction action) {
    return OutlinedButton(
      onPressed: () => Navigator.of(context).pop(action.result),
      style: OutlinedButton.styleFrom(
        foregroundColor: action.textColor,
        backgroundColor: action.color,
        side: const BorderSide(color: Colors.black, width: 3),
        shape: RoundedRectangleBorder(
          borderRadius: rounded ? BorderRadius.circular(6) : BorderRadius.zero,
        ),
        minimumSize: const Size.fromHeight(44),
        textStyle: _fontStyle(fontSize: 16),
      ),
      child: Text(action.label),
    );
  }

  Widget _alertButton(BuildContext context, _DialogAction action) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(6),
        boxShadow: const [BoxShadow(color: Colors.black, offset: Offset(3, 3))],
      ),
      child: OutlinedButton(
        onPressed: () => Navigator.of(context).pop(action.result),
        style: OutlinedButton.styleFrom(
          foregroundColor: action.textColor,
          backgroundColor: action.color,
          side: const BorderSide(color: Colors.black, width: 3),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
          minimumSize: const Size(110, 44),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          textStyle: _fontStyle(fontSize: 16),
        ),
        child: Text(action.label),
      ),
    );
  }

  TextStyle _fontStyle({required double fontSize}) {
    final baseStyle = rounded
        ? GoogleFonts.pixelifySans()
        : GoogleFonts.spaceMono();
    return baseStyle.copyWith(fontSize: fontSize, fontWeight: FontWeight.w800);
  }
}

class _DialogAction {
  const _DialogAction({
    required this.label,
    required this.color,
    this.textColor = Colors.black,
    this.result,
  });

  final String label;
  final Color color;
  final Color textColor;
  final Object? result;
}
