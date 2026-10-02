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

Future<void> showPixelError(
  BuildContext context, {
  required String message,
}) {
  return showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) => _PixelDialog(
      message: message,
      backgroundColor: const Color(0xFFFFD6D6),
      textColor: const Color(0xFF7A0000),
      rounded: true,
      actions: const [
        _DialogAction(label: 'OK', color: Color(0xFFFF4D4D)),
      ],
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
          maxWidth: 550,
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
                style: _fontStyle(fontSize: 22).copyWith(color: textColor),
              ),
              const SizedBox(height: 34),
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
        foregroundColor: action.label == 'OK' ? Colors.white : Colors.black,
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

  TextStyle _fontStyle({required double fontSize}) {
    final baseStyle = rounded
        ? GoogleFonts.pixelifySans()
        : GoogleFonts.spaceMono();
    return baseStyle.copyWith(
      fontSize: fontSize,
      fontWeight: FontWeight.w800,
    );
  }
}

class _DialogAction {
  const _DialogAction({required this.label, required this.color, this.result});

  final String label;
  final Color color;
  final bool? result;
}
