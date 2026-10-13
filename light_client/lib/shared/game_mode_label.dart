import 'package:flutter/widgets.dart';

import '../l10n/generated/app_localizations.dart';

/// The server stores a map/game's mode as the literal display string
/// ('Classique' / 'Capture the flag' - see the GameType enum shared with the
/// server), not a locale-neutral code: there is no translation layer on the
/// way in. This maps the known values for display; anything unrecognized
/// (including user-authored content, were that ever the case) is shown as-is.
String gameModeLabel(BuildContext context, String rawMode) {
  final l10n = AppLocalizations.of(context);
  switch (rawMode) {
    case 'Classique':
      return l10n.gameModeClassic;
    case 'Capture the flag':
      return l10n.gameModeCtf;
    default:
      return rawMode;
  }
}
