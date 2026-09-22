import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../shared/widgets/space_background.dart';
import 'auth_feedback.dart';
import 'auth_scope.dart';
import 'auth_visuals.dart';

class WelcomePage extends StatelessWidget {
  const WelcomePage({super.key});

  static const _memberNames = [
    'Hubert Khouzam',
    'Maxime Spencer',
    'André LePatient Boumkwo Masse',
    'Elias Dawiss',
    'Amen Allah Ben Cheikh',
    'Victor Popovic',
  ];

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    void open(String route) {
      if (auth.isBusy) return;
      auth.clearError();
      Navigator.of(context).pushNamed(route);
    }

    return Theme(
      data: AuthVisuals.theme(context),
      child: PopScope(
        canPop: !auth.isBusy,
        child: Scaffold(
          body: SpaceBackground(
            child: SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) => SingleChildScrollView(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      minHeight: math.max(400, constraints.maxHeight),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 24),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                'INVASION',
                                style: AuthVisuals.heading.copyWith(
                                  fontSize: (constraints.maxWidth * 0.077)
                                      .clamp(32, 110),
                                  letterSpacing: 6,
                                  shadows: const [
                                    Shadow(
                                      color: AuthVisuals.blue,
                                      blurRadius: 5,
                                    ),
                                    Shadow(
                                      color: AuthVisuals.blue,
                                      blurRadius: 10,
                                    ),
                                    Shadow(
                                      color: AuthVisuals.blue,
                                      blurRadius: 20,
                                    ),
                                    Shadow(
                                      color: AuthVisuals.blue,
                                      blurRadius: 40,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          Image.asset(
                            'assets/background-images/spaceship.gif',
                            width: math.min(560, constraints.maxWidth * 0.5),
                            height: (constraints.maxHeight * 0.22).clamp(
                              90,
                              210,
                            ),
                            fit: BoxFit.contain,
                          ),
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 28),
                            child: Column(
                              children: [
                                if (auth.isBusy || auth.error != null)
                                  const SizedBox(
                                    width: 400,
                                    child: AuthFeedback(),
                                  ),
                                Wrap(
                                  alignment: WrapAlignment.center,
                                  spacing: 24,
                                  runSpacing: 16,
                                  children: [
                                    _WelcomeButton(
                                      buttonKey: const ValueKey(
                                        'welcome-login-button',
                                      ),
                                      label: 'Se connecter',
                                      onPressed: auth.isBusy
                                          ? null
                                          : () => open('/login'),
                                    ),
                                    _WelcomeButton(
                                      buttonKey: const ValueKey(
                                        'welcome-signup-button',
                                      ),
                                      label: 'Créer un compte',
                                      onPressed: auth.isBusy
                                          ? null
                                          : () => open('/signup'),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Column(
                              children: [
                                const Text(
                                  'Équipe 202',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 16,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Wrap(
                                  alignment: WrapAlignment.center,
                                  children: [
                                    for (
                                      final (index, name)
                                          in _memberNames.indexed
                                    ) ...[
                                      Text(
                                        name,
                                        style: TextStyle(
                                          color: index.isEven
                                              ? AuthVisuals.purple
                                              : AuthVisuals.lightBlue,
                                        ),
                                      ),
                                      if (index < _memberNames.length - 1)
                                        const Text(', '),
                                    ],
                                  ],
                                ),
                              ],
                            ),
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
    );
  }
}

class _WelcomeButton extends StatelessWidget {
  const _WelcomeButton({
    required this.buttonKey,
    required this.label,
    required this.onPressed,
  });
  final Key buttonKey;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Container(
    width: 220,
    height: 90,
    decoration: BoxDecoration(
      image: const DecorationImage(
        image: AssetImage('assets/button-images/large-button-1.png'),
        fit: BoxFit.cover,
      ),
      border: Border.all(color: AuthVisuals.blue, width: 2),
      borderRadius: BorderRadius.circular(8),
      boxShadow: AuthVisuals.glow,
    ),
    child: TextButton(
      key: buttonKey,
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: AuthVisuals.lightBlue,
        textStyle: const TextStyle(
          fontFamily: 'monospace',
          fontWeight: FontWeight.bold,
          fontSize: 24,
          letterSpacing: 2.4,
          height: 1.4,
        ),
      ),
      // Preserve the spoken label while matching the heavy uppercase display.
      child: Text(
        label.toUpperCase(),
        semanticsLabel: label,
        textAlign: TextAlign.center,
      ),
    ),
  );
}
