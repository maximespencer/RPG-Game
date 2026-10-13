import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/locale/app_locale.dart';
import '../../shared/locale/app_locale_scope.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../auth/auth_scope.dart';

/// Lets the signed-in user pick a predefined visual theme and language. The
/// theme choice is saved on the account (`profiles.theme`) by
/// [AuthState.updateTheme]; the language is applied immediately via
/// [AppLocale] and, once signed in, also saved on the account
/// (`profiles.language`) by [AuthState.updateLanguage] — see AppLocale's doc
/// comment for why language additionally needs a device-local fallback.
/// Both apply again after reconnecting from this client or the heavy client.
class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final auth = AuthScope.of(context);
    final appLocale = AppLocaleScope.of(context);
    final currentTheme = AppThemeOption.fromValue(auth.user?.theme);
    return GameSelectionScaffold(
      title: l10n.settingsTitle,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _SectionLabel(l10n.themeSectionLabel),
          const SizedBox(height: 8),
          for (final option in AppThemeOption.values)
            _OptionTile(
              key: ValueKey('theme-option-${option.value}'),
              label: switch (option) {
                AppThemeOption.dark => l10n.themeDark,
                AppThemeOption.light => l10n.themeLight,
              },
              selected: option == currentTheme,
              onSelected: () => auth.updateTheme(option.value),
            ),
          const SizedBox(height: 20),
          _SectionLabel(l10n.languageSectionLabel),
          const SizedBox(height: 8),
          for (final option in AppLanguageOption.values)
            _OptionTile(
              key: ValueKey('language-option-${option.value}'),
              label: switch (option) {
                AppLanguageOption.french => l10n.languageFrench,
                AppLanguageOption.english => l10n.languageEnglish,
              },
              selected: option == appLocale.option,
              onSelected: () {
                appLocale.setOption(option);
                if (auth.isAuthenticated) auth.updateLanguage(option.value);
              },
            ),
        ],
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    style: TextStyle(
      color: AppPalette.of(context).onBackground,
      fontWeight: FontWeight.bold,
      fontSize: 18,
    ),
  );
}

class _OptionTile extends StatelessWidget {
  const _OptionTile({
    super.key,
    required this.label,
    required this.selected,
    required this.onSelected,
  });

  final String label;
  final bool selected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: palette.glassBase.withValues(alpha: 0.6),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: BorderSide(
            color: selected ? AppTheme.midBlue : palette.glassBorder,
            width: selected ? 2 : 1,
          ),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onSelected,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(
                  selected
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                  color: selected
                      ? AppTheme.midBlue
                      : palette.onBackgroundMuted,
                ),
                const SizedBox(width: 12),
                Text(
                  label,
                  style: TextStyle(
                    color: palette.onBackground,
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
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
