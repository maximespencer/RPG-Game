import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../theme/app_palette.dart';
import '../theme/app_theme.dart';
import 'account_badge.dart';
import 'space_background.dart';

/// Cadre commun aux écrans de création et de jointure du client lourd.
class GameSelectionScaffold extends StatefulWidget {
  const GameSelectionScaffold({
    required this.title,
    this.alertMessage,
    this.onBack,
    this.confirmBack,
    this.popToRootOnBack = false,
    this.showAccountBadge = false,
    this.frostedHeader = false,
    this.onOpenProfile,
    this.onOpenSettings,
    this.onLogout,
    required this.child,
    super.key,
  });

  final String title;
  final String? alertMessage;
  final VoidCallback? onBack;
  final Future<bool> Function()? confirmBack;
  final bool popToRootOnBack;

  /// Shows the shared profile, settings, and logout controls in the header.
  final bool showAccountBadge;

  /// Matches translucent waiting-room panels without changing other screens.
  final bool frostedHeader;

  /// Callback overrides also enable the account badge for compatibility with
  /// pages that provide custom navigation or logout behavior.
  final Future<void> Function()? onOpenProfile;
  final Future<void> Function()? onOpenSettings;
  final VoidCallback? onLogout;
  final Widget child;

  @override
  State<GameSelectionScaffold> createState() => _GameSelectionScaffoldState();
}

class _GameSelectionScaffoldState extends State<GameSelectionScaffold> {
  Timer? _alertTimer;
  bool _showAlert = false;

  @override
  void initState() {
    super.initState();
    _showAlert = widget.alertMessage != null;
    if (_showAlert) _startAlertTimer();
  }

  @override
  void didUpdateWidget(covariant GameSelectionScaffold oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.alertMessage == oldWidget.alertMessage) return;
    _alertTimer?.cancel();
    _showAlert = widget.alertMessage != null;
    if (_showAlert) _startAlertTimer();
  }

  @override
  void dispose() {
    _alertTimer?.cancel();
    super.dispose();
  }

  void _closeAlert() {
    _alertTimer?.cancel();
    if (mounted) setState(() => _showAlert = false);
  }

  void _startAlertTimer() {
    _alertTimer?.cancel();
    _alertTimer = Timer(const Duration(milliseconds: 3000), _closeAlert);
  }

  // A page that confirms or reacts to leaving must also get Android's Back
  // gesture: popping the route directly would skip its leave logic.
  bool get _ownsBack => widget.confirmBack != null || widget.onBack != null;

  Future<void> _handleBack() async {
    if (widget.confirmBack != null && !await widget.confirmBack!()) return;
    widget.onBack?.call();
    if (!mounted) return;
    if (widget.popToRootOnBack) {
      Navigator.of(context).popUntil((route) => route.isFirst);
    } else {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_ownsBack,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleBack();
      },
      child: _buildScaffold(),
    );
  }

  Widget _buildScaffold() {
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          SpaceBackground(
            child: SafeArea(
              child: Column(
                children: [
                  _PageHeader(
                    title: widget.title,
                    onBack: _handleBack,
                    showAccountBadge: widget.showAccountBadge,
                    frostedHeader: widget.frostedHeader,
                    onOpenProfile: widget.onOpenProfile,
                    onOpenSettings: widget.onOpenSettings,
                    onLogout: widget.onLogout,
                  ),
                  Expanded(child: widget.child),
                ],
              ),
            ),
          ),
          if (_showAlert && widget.alertMessage != null)
            _InfoAlert(message: widget.alertMessage!, onClose: _closeAlert),
        ],
      ),
    );
  }
}

class _PageHeader extends StatelessWidget {
  const _PageHeader({
    required this.title,
    required this.onBack,
    required this.showAccountBadge,
    required this.frostedHeader,
    this.onOpenProfile,
    this.onOpenSettings,
    this.onLogout,
  });

  final String title;
  final Future<void> Function() onBack;
  final bool showAccountBadge;
  final bool frostedHeader;
  final Future<void> Function()? onOpenProfile;
  final Future<void> Function()? onOpenSettings;
  final VoidCallback? onLogout;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: double.infinity,
      height: 58,
      margin: const EdgeInsets.symmetric(horizontal: 6),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(10),
        boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 20)],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(10),
        child: BackdropFilter(
          filter: ImageFilter.blur(
            sigmaX: isDark || frostedHeader ? 10 : 2,
            sigmaY: isDark || frostedHeader ? 10 : 2,
          ),
          child: Container(
            decoration: BoxDecoration(
              color: frostedHeader
                  ? palette.glassBase.withValues(alpha: 0.6)
                  : palette.panelFill(),
              border: Border.all(color: palette.panelStroke(0.4), width: 2),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Stack(
              alignment: Alignment.center,
              children: [
                // Equal side margins keep the title centered on the screen
                // while reserving space for the back button in either
                // orientation.
                Positioned.fill(
                  left: showAccountBadge || onLogout != null ? 270 : 130,
                  right: showAccountBadge || onLogout != null ? 270 : 130,
                  child: Center(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        title,
                        key: const ValueKey('page-header-title'),
                        maxLines: 1,
                        softWrap: false,
                        textAlign: TextAlign.center,
                        style: GoogleFonts.pressStart2p(
                          color: palette.onBackground,
                          fontSize: 28,
                          letterSpacing: 1,
                          shadows: palette.isOrbital
                              ? null
                              : const [
                                  Shadow(offset: Offset(2, 2)),
                                  Shadow(offset: Offset(-2, -2)),
                                ],
                        ),
                      ),
                    ),
                  ),
                ),
                Positioned(
                  left: 15,
                  width: 105,
                  child: OutlinedButton.icon(
                    onPressed: onBack,
                    icon: const Icon(Icons.arrow_back_ios, size: 16),
                    label: Text(
                      AppLocalizations.of(context).backButton,
                      style: GoogleFonts.spaceMono(),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.white,
                      side: BorderSide(
                        color: AppPalette.of(context).outline,
                        width: 3,
                      ),
                      backgroundColor: AppPalette.of(context).action,
                      shape: const RoundedRectangleBorder(),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                    ),
                  ),
                ),
                if (showAccountBadge || onLogout != null)
                  Positioned(
                    right: 15,
                    child: AccountBadge(
                      keyPrefix: 'page-header',
                      logoutButtonKey: const ValueKey('logout-button'),
                      onOpenProfile: onOpenProfile,
                      onOpenSettings: onOpenSettings,
                      onLogout: onLogout == null
                          ? null
                          : () async => onLogout!(),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _InfoAlert extends StatelessWidget {
  const _InfoAlert({required this.message, required this.onClose});

  final String message;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Positioned(
      top: MediaQuery.viewPaddingOf(context).top + 20,
      left: 20,
      right: 34,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 700),
          child: Container(
            height: 62,
            padding: const EdgeInsets.symmetric(horizontal: 20),
            decoration: BoxDecoration(
              color: AppPalette.of(context).action,
              border: Border.all(
                color: AppPalette.of(context).outline,
                width: 3,
              ),
              boxShadow: [
                BoxShadow(
                  color: AppPalette.of(context).isOrbital
                      ? AppPalette.of(context).shadow
                      : Colors.black,
                  offset: Offset(6, 6),
                ),
              ],
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    message,
                    style: GoogleFonts.pixelifySans(
                      color: AppTheme.white,
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                GestureDetector(
                  onTap: onClose,
                  child: Container(
                    width: 32,
                    height: 32,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: AppPalette.of(context).action,
                      border: Border.all(
                        color: AppPalette.of(context).outline,
                        width: 3,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: AppPalette.of(context).isOrbital
                              ? AppPalette.of(context).shadow
                              : Colors.black,
                          offset: Offset(3, 3),
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.close,
                      color: Colors.black,
                      size: 17,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
