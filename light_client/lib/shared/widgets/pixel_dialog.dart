import 'package:flutter/material.dart';

import '../theme/app_palette.dart';

import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../theme/app_theme.dart';

Future<bool> showPixelConfirmation(
  BuildContext context, {
  required String message,
  String? confirmLabel,
}) async {
  final l10n = AppLocalizations.of(context);
  return await showDialog<bool>(
        context: context,
        builder: (dialogContext) => _PixelDialog(
          message: message,
          backgroundColor: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).surface
              : AppTheme.lightBlue,
          textColor: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).onBackground
              : Colors.black,
          actions: [
            _DialogAction(
              label: l10n.cancelButton,
              color: Colors.white,
              result: false,
            ),
            _DialogAction(
              label: confirmLabel ?? l10n.confirmButton,
              color: AppPalette.of(context).primary,
              textColor: AppPalette.of(context).isOrbital
                  ? Colors.white
                  : Colors.black,
              result: true,
            ),
          ],
        ),
      ) ??
      false;
}

/// Presents a required choice using the same pixel dialog as the
/// waiting-room exit confirmation.
Future<T?> showPixelChoice<T>(
  BuildContext context, {
  required String message,
  required Map<String, T> choices,
}) {
  final l10n = AppLocalizations.of(context);
  final entries = choices.entries.toList(growable: false);
  return showDialog<T>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) => PopScope(
      canPop: false,
      child: _PixelDialog(
        message: message,
        backgroundColor: AppPalette.of(context).isOrbital
            ? AppPalette.of(context).surface
            : AppTheme.lightBlue,
        textColor: AppPalette.of(context).isOrbital
            ? AppPalette.of(context).onBackground
            : Colors.black,
        backAction: _DialogAction(
          label: l10n.backButton,
          color: Colors.white,
          result: null,
        ),
        actions: [
          for (var index = 0; index < entries.length; index++)
            _DialogAction(
              label: entries[index].key,
              color: index == 0 ? Colors.white : AppPalette.of(context).primary,
              textColor: AppPalette.of(context).isOrbital && index > 0
                  ? Colors.white
                  : Colors.black,
              result: entries[index].value,
            ),
        ],
      ),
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

Color _alertBarrierColor(BuildContext context) {
  final palette = AppPalette.of(context);
  return palette.isOrbital
      ? palette.background.withValues(alpha: 0.65)
      : const Color(0x80000000);
}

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
    barrierColor: _alertBarrierColor(context),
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
          for (final button
              in (buttons ??
                      <String, T?>{AppLocalizations.of(context).okButton: null})
                  .entries)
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

/// An alert above a global overlay, using the same content as [showPixelAlert].
class PixelAlertOverlay extends StatelessWidget {
  const PixelAlertOverlay({
    required this.message,
    required this.onClose,
    this.type = PixelAlertType.info,
    super.key,
  });

  final String message;
  final VoidCallback onClose;
  final PixelAlertType type;

  @override
  Widget build(BuildContext context) => Positioned.fill(
    child: BlockSemantics(
      child: Stack(
        children: [
          ModalBarrier(dismissible: false, color: _alertBarrierColor(context)),
          Semantics(
            scopesRoute: true,
            explicitChildNodes: true,
            namesRoute: true,
            label: message,
            child: _PixelDialog(
              message: message,
              backgroundColor: type.background,
              textColor: type.text,
              rounded: true,
              onClose: onClose,
              actions: [
                _DialogAction(
                  label: AppLocalizations.of(context).okButton,
                  color: type.button,
                  textColor: type.buttonText,
                  result: null,
                ),
              ],
            ),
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
    this.backAction,
    this.onClose,
  });

  final String message;
  final Color backgroundColor;
  final Color textColor;
  final List<_DialogAction> actions;
  final bool rounded;
  final _DialogAction? backAction;
  final VoidCallback? onClose;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.transparent,
      elevation: 0,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          // The heavy alert modal / destructive dialog sizes.
          minWidth: backAction != null ? 440 : (rounded ? 300 : 350),
          maxWidth: backAction != null ? 440 : 500,
          minHeight: rounded || backAction != null ? 0 : 200,
        ),
        child: Container(
          padding: EdgeInsets.symmetric(
            horizontal: 24,
            vertical: backAction != null ? 48 : 24,
          ),
          decoration: BoxDecoration(
            color: backgroundColor,
            border: Border.all(color: AppPalette.of(context).outline, width: 3),
            borderRadius: BorderRadius.circular(12),
            // A darker shade of the fill: a same-tint shadow read as a second,
            // stacked popup, and a black one vanished on the dark background.
            boxShadow: [
              BoxShadow(
                color: Color.lerp(backgroundColor, Colors.black, 0.35)!,
                offset: const Offset(9, 9),
              ),
            ],
          ),
          child: Stack(
            children: [
              Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisAlignment: backAction == null
                    ? MainAxisAlignment.spaceBetween
                    : MainAxisAlignment.start,
                children: [
                  if (backAction != null) ...[
                    Align(
                      alignment: Alignment.centerLeft,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(6),
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black,
                              offset: Offset(3, 3),
                            ),
                          ],
                        ),
                        child: OutlinedButton.icon(
                          onPressed: () =>
                              Navigator.of(context).pop(backAction!.result),
                          icon: const Icon(Icons.arrow_back_ios, size: 16),
                          label: Text(
                            backAction!.label,
                            style: GoogleFonts.spaceMono(),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppTheme.white,
                            side: const BorderSide(
                              color: Colors.black,
                              width: 3,
                            ),
                            backgroundColor: AppPalette.of(context).action,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(6),
                            ),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 32),
                  ],
                  Text(
                    message,
                    textAlign: TextAlign.center,
                    style: _fontStyle(fontSize: rounded ? 19.2 : 22).copyWith(
                      color: textColor,
                      height: rounded || backAction != null ? 1.4 : null,
                    ),
                  ),
                  SizedBox(height: backAction == null ? 34 : 32),
                  if (rounded)
                    // The alert modal's buttons: as wide as their label, centred.
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 16,
                      runSpacing: 16,
                      children: [
                        for (final action in actions)
                          _alertButton(context, action),
                      ],
                    )
                  else
                    Row(
                      children: [
                        for (
                          var index = 0;
                          index < actions.length;
                          index++
                        ) ...[
                          if (index > 0) const SizedBox(width: 10),
                          Expanded(
                            child: _actionButton(context, actions[index]),
                          ),
                        ],
                      ],
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  // The destructive dialog's buttons: equal halves, with a hard shadow.
  Widget _actionButton(BuildContext context, _DialogAction action) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(6),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : Colors.black,
            offset: const Offset(3, 3),
          ),
        ],
      ),
      child: _plainActionButton(context, action),
    );
  }

  Widget _plainActionButton(BuildContext context, _DialogAction action) {
    return OutlinedButton(
      onPressed: () => Navigator.of(context).pop(action.result),
      style: OutlinedButton.styleFrom(
        foregroundColor: action.textColor,
        backgroundColor: action.color,
        side: BorderSide(color: AppPalette.of(context).outline, width: 3),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
        minimumSize: const Size.fromHeight(44),
        padding: backAction != null
            ? const EdgeInsets.symmetric(horizontal: 14, vertical: 8)
            : null,
        tapTargetSize: backAction != null
            ? MaterialTapTargetSize.shrinkWrap
            : null,
        textStyle: _fontStyle(fontSize: 16),
      ),
      child: Text(action.label),
    );
  }

  Widget _alertButton(BuildContext context, _DialogAction action) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(6),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : Colors.black,
            offset: Offset(3, 3),
          ),
        ],
      ),
      child: OutlinedButton(
        onPressed: onClose ?? () => Navigator.of(context).pop(action.result),
        style: OutlinedButton.styleFrom(
          foregroundColor: action.textColor,
          backgroundColor: action.color,
          side: BorderSide(color: AppPalette.of(context).outline, width: 3),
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
