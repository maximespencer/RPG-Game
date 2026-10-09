import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/widgets/space_background.dart';
import 'auth_scope.dart';
import 'auth_visuals.dart';

class AuthPageScaffold extends StatelessWidget {
  const AuthPageScaffold({
    required this.title,
    required this.child,
    this.maxWidth = 400,
    this.fieldWidth = 400,
    super.key,
  });

  final String title;
  final Widget child;
  final double maxWidth;
  final double fieldWidth;

  @override
  Widget build(BuildContext context) {
    final busy = AuthScope.of(context).isBusy;
    return Theme(
      data: AuthVisuals.theme(context),
      child: PopScope(
        canPop: !busy,
        child: Scaffold(
          body: SpaceBackground(
            child: SafeArea(
              child: Stack(
                children: [
                  LayoutBuilder(
                    builder: (context, constraints) => SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(16, 72, 16, 24),
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          minHeight: math.max(0, constraints.maxHeight - 96),
                        ),
                        child: Center(
                          child: Container(
                            width: double.infinity,
                            constraints: BoxConstraints(maxWidth: maxWidth),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(15),
                              boxShadow: const [
                                BoxShadow(
                                  color: Colors.black38,
                                  blurRadius: 20,
                                  offset: Offset(0, 4),
                                ),
                              ],
                            ),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(15),
                              child: BackdropFilter(
                                filter: ImageFilter.blur(
                                  sigmaX: 10,
                                  sigmaY: 10,
                                ),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 20,
                                    vertical: 28,
                                  ),
                                  decoration: BoxDecoration(
                                    color: AuthVisuals.panel,
                                    borderRadius: BorderRadius.circular(15),
                                    border: Border.all(
                                      color: const Color(0x66636463),
                                      width: 2,
                                    ),
                                  ),
                                  child: Column(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      FittedBox(
                                        fit: BoxFit.scaleDown,
                                        child: Text(
                                          title,
                                          style: AuthVisuals.heading,
                                        ),
                                      ),
                                      const SizedBox(height: 28),
                                      ConstrainedBox(
                                        constraints: BoxConstraints(
                                          maxWidth: fieldWidth,
                                        ),
                                        child: child,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    top: 16,
                    left: 20,
                    child: TextButton.icon(
                      key: const ValueKey('auth-back-button'),
                      onPressed: busy
                          ? null
                          : () => Navigator.of(context).maybePop(),
                      style: TextButton.styleFrom(
                        backgroundColor: const Color(0xFF7209B7),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        minimumSize: const Size(100, 40),
                        shape: const RoundedRectangleBorder(),
                        textStyle: const TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      icon: const Icon(Icons.arrow_back_ios_new, size: 20),
                      label: Text(AppLocalizations.of(context).backButton),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
