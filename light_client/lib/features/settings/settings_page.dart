import 'package:flutter/material.dart';

import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../auth/auth_scope.dart';

/// Lets the signed-in user pick a predefined visual theme. The choice is
/// saved on the account (`profiles.theme`) by [AuthState.updateTheme], so it
/// applies again after reconnecting from this client or the heavy client.
class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final current = AppThemeOption.fromValue(auth.user?.theme);
    return GameSelectionScaffold(
      title: 'PARAMÈTRES',
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Thème visuel',
            style: TextStyle(
              color: AppPalette.of(context).onBackground,
              fontWeight: FontWeight.bold,
              fontSize: 18,
            ),
          ),
          const SizedBox(height: 8),
          for (final option in AppThemeOption.values)
            _ThemeOptionTile(
              key: ValueKey('theme-option-${option.value}'),
              option: option,
              selected: option == current,
              onSelected: () => auth.updateTheme(option.value),
            ),
        ],
      ),
    );
  }
}

class _ThemeOptionTile extends StatelessWidget {
  const _ThemeOptionTile({
    super.key,
    required this.option,
    required this.selected,
    required this.onSelected,
  });

  final AppThemeOption option;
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
                  option.label,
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
