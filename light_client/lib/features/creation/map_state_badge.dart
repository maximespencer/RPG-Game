import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_theme.dart';

(String, IconData) _display(AppLocalizations l10n, String state) =>
    switch (state) {
      'private' => (l10n.mapStatePrivate, Icons.lock),
      'shared' => (l10n.mapStateShared, Icons.group),
      _ => (l10n.mapStatePublic, Icons.public),
    };

/// Read-only state of a map (SRS 3.6.2), same labels as the heavy client.
class MapStateBadge extends StatelessWidget {
  const MapStateBadge({super.key, required this.state});

  final String state;

  @override
  Widget build(BuildContext context) {
    final (label, icon) = _display(AppLocalizations.of(context), state);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppTheme.purple,
        border: Border.all(color: Colors.black, width: 3),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: AppTheme.white),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              color: AppTheme.white,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
