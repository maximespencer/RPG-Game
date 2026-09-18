import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../theme/app_theme.dart';
import 'space_background.dart';

/// Cadre commun aux écrans de création et de jointure du client lourd.
class GameSelectionScaffold extends StatefulWidget {
  const GameSelectionScaffold({
    required this.title,
    this.alertMessage,
    this.onBack,
    this.confirmBack,
    this.popToRootOnBack = false,
    required this.child,
    super.key,
  });

  final String title;
  final String? alertMessage;
  final VoidCallback? onBack;
  final Future<bool> Function()? confirmBack;
  final bool popToRootOnBack;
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

  @override
  Widget build(BuildContext context) {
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
                    onBack: () async {
                      if (widget.confirmBack != null &&
                          !await widget.confirmBack!()) {
                        return;
                      }
                      widget.onBack?.call();
                      if (!context.mounted) return;
                      if (widget.popToRootOnBack) {
                        Navigator.of(context).popUntil((route) => route.isFirst);
                      } else {
                        Navigator.of(context).pop();
                      }
                    },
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
  const _PageHeader({required this.title, required this.onBack});

  final String title;
  final Future<void> Function() onBack;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      height: 58,
      margin: const EdgeInsets.symmetric(horizontal: 6),
      decoration: BoxDecoration(
        color: const Color(0xCC141428),
        border: Border.all(color: const Color(0x66999999), width: 2),
        borderRadius: BorderRadius.circular(10),
        boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 20)],
      ),
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Equal side margins keep the title centered on the screen while
          // reserving space for the back button in either orientation.
          Positioned.fill(
            left: 130,
            right: 130,
            child: Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  title,
                  maxLines: 1,
                  softWrap: false,
                  textAlign: TextAlign.center,
                  style: GoogleFonts.pressStart2p(
                    color: AppTheme.white,
                    fontSize: 28,
                    letterSpacing: 1,
                    shadows: const [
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
              label: Text('Retour', style: GoogleFonts.spaceMono()),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppTheme.white,
                side: const BorderSide(color: Colors.black, width: 3),
                backgroundColor: AppTheme.purple,
                shape: const RoundedRectangleBorder(),
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 5,
                ),
              ),
            ),
          ),
        ],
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
              color: AppTheme.purple,
              border: Border.all(color: Colors.black, width: 3),
              boxShadow: const [
                BoxShadow(color: Colors.black, offset: Offset(6, 6)),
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
                      color: AppTheme.purple,
                      border: Border.all(color: Colors.black, width: 3),
                      boxShadow: const [
                        BoxShadow(color: Colors.black, offset: Offset(3, 3)),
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
