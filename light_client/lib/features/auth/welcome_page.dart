import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/locale/app_locale.dart';
import '../../shared/locale/app_locale_scope.dart';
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
    final l10n = AppLocalizations.of(context);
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
              child: Stack(
                children: [
                  // Positioned.fill (rather than leaving this as the Stack's
                  // sole non-positioned child) keeps it under the same tight
                  // constraints it had before the toggle was introduced —
                  // otherwise the Stack loosens its width, letting it shrink
                  // to content size and render left-aligned instead of
                  // filling/centering across the screen.
                  Positioned.fill(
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
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 24,
                                  ),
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
                                  width: math.min(
                                    560,
                                    constraints.maxWidth * 0.5,
                                  ),
                                  height: (constraints.maxHeight * 0.22).clamp(
                                    90,
                                    210,
                                  ),
                                  fit: BoxFit.contain,
                                ),
                                Padding(
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 28,
                                  ),
                                  child: Column(
                                    children: [
                                      // Always mounted: it announces how the
                                      // previous session ended.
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
                                            label: l10n.welcomeLogin,
                                            onPressed: auth.isBusy
                                                ? null
                                                : () => open('/login'),
                                          ),
                                          _WelcomeButton(
                                            buttonKey: const ValueKey(
                                              'welcome-signup-button',
                                            ),
                                            label: l10n.welcomeSignup,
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
                                      Text(
                                        l10n.teamLabel,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 16,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Wrap(
                                        alignment: WrapAlignment.center,
                                        children: [
                                          for (final (index, name)
                                              in _memberNames.indexed) ...[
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
                  const Positioned(
                    top: 12,
                    right: 16,
                    child: _LanguageToggle(),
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

/// The only language entry point before authentication — the spec requires
/// the choice to be available "dès le lancement de l'application, même
/// avant une authentification". Applies to [AppLocale] immediately; there is
/// no account yet to sync to (AuthState.updateLanguage happens once signed
/// in, from SettingsPage).
class _LanguageToggle extends StatelessWidget {
  const _LanguageToggle();

  @override
  Widget build(BuildContext context) {
    final appLocale = AppLocaleScope.of(context);
    return ListenableBuilder(
      listenable: appLocale,
      builder: (context, _) => DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0x33000000),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: const Color(0x66636463)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final option in AppLanguageOption.values)
              _LanguageButton(
                key: ValueKey('welcome-language-${option.value}'),
                label: option.value.toUpperCase(),
                selected: option == appLocale.option,
                onPressed: () => appLocale.setOption(option),
              ),
          ],
        ),
      ),
    );
  }
}

class _LanguageButton extends StatelessWidget {
  const _LanguageButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => SizedBox(
    // Fixed size on both axes: without it, TextButton's default 48dp
    // minimum tap target inflates the row's height, and the bold/normal
    // weight swap between selected and unselected labels shifts each
    // button's width, both of which visibly shifted the pill as it was
    // toggled.
    width: 40,
    height: 32,
    child: TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: selected ? AuthVisuals.blue : AuthVisuals.gray,
        minimumSize: const Size(40, 32),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        padding: EdgeInsets.zero,
        shape: const RoundedRectangleBorder(),
        textStyle: const TextStyle(fontFamily: 'monospace', fontSize: 13),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontWeight: selected ? FontWeight.bold : FontWeight.normal,
        ),
      ),
    ),
  );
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
