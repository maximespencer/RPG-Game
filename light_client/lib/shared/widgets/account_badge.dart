import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../features/auth/auth_scope.dart';
import '../../features/auth/registration_rules.dart';
import '../../features/settings/settings_page.dart';
import '../../l10n/generated/app_localizations.dart';

/// Header account controls shared by the game and statistics pages.
class AccountBadge extends StatelessWidget {
  const AccountBadge({
    this.keyPrefix = 'account',
    this.avatarKey,
    this.settingsButtonKey,
    this.logoutButtonKey,
    this.onOpenSettings,
    this.onLogout,
    super.key,
  });

  final String keyPrefix;
  final Key? avatarKey;
  final Key? settingsButtonKey;
  final Key? logoutButtonKey;
  final Future<void> Function()? onOpenSettings;
  final Future<void> Function()? onLogout;

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final l10n = AppLocalizations.of(context);
    final profile = auth.user;
    if (profile == null) {
      return IconButton(
        key: logoutButtonKey ?? ValueKey('$keyPrefix-logout-button'),
        tooltip: l10n.logoutTooltip,
        visualDensity: VisualDensity.compact,
        onPressed: () async {
          if (onLogout != null) {
            await onLogout!();
          } else {
            await auth.logout();
          }
        },
        icon: const Icon(Icons.exit_to_app, color: Colors.white, size: 23),
      );
    }

    final predefinedIndex = RegistrationRules.avatars.indexOf(profile.avatar);
    final ImageProvider? avatar = profile.customAvatarUrl != null
        ? NetworkImage(profile.customAvatarUrl!)
        : predefinedIndex < 0
        ? null
        : AssetImage('assets/avatars/avatar${predefinedIndex + 1}.webp');

    Future<void> openSettings() async {
      if (onOpenSettings != null) {
        await onOpenSettings!();
        return;
      }
      if (!context.mounted) return;
      await Navigator.of(context)
          .push(MaterialPageRoute<void>(builder: (_) => const SettingsPage()));
    }

    Future<void> logout() async {
      if (onLogout != null) {
        await onLogout!();
      } else {
        await auth.logout();
      }
    }

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        InkWell(
          key: ValueKey('$keyPrefix-account-button'),
          onTap: openSettings,
          borderRadius: BorderRadius.circular(20),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Semantics(
                key: avatarKey,
                image: true,
                label: l10n.avatarSemanticLabelOf(profile.username),
                child: ExcludeSemantics(
                  child: Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: const Color(0xFF101027),
                      border: Border.all(
                        color: const Color(0xFF4867E8),
                        width: 2,
                      ),
                    ),
                    child: ClipOval(
                      child: avatar == null
                          ? const Icon(
                              Icons.person,
                              color: Colors.white,
                              size: 21,
                            )
                          : Image(
                              image: avatar,
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => const Icon(
                                Icons.person,
                                color: Colors.white,
                                size: 21,
                              ),
                            ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 105),
                child: Text(
                  profile.username,
                  overflow: TextOverflow.ellipsis,
                  maxLines: 1,
                  style: GoogleFonts.roboto(color: Colors.white, fontSize: 16),
                ),
              ),
            ],
          ),
        ),
        IconButton(
          key: settingsButtonKey ?? ValueKey('$keyPrefix-settings-button'),
          tooltip: l10n.settingsTooltip,
          visualDensity: VisualDensity.compact,
          onPressed: openSettings,
          icon: const Icon(Icons.settings, color: Colors.white, size: 22),
        ),
        IconButton(
          key: logoutButtonKey ?? ValueKey('$keyPrefix-logout-button'),
          tooltip: l10n.logoutTooltip,
          visualDensity: VisualDensity.compact,
          onPressed: logout,
          icon: const Icon(Icons.exit_to_app, color: Colors.white, size: 23),
        ),
      ],
    );
  }
}
