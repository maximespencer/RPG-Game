import 'package:flutter/material.dart';

import '../theme/app_palette.dart';

import 'package:google_fonts/google_fonts.dart';

import '../../features/auth/auth_scope.dart';
import '../../features/auth/account_avatar.dart';
import '../../features/account/account_page.dart';
import '../../l10n/generated/app_localizations.dart';
import '../../features/boutique/name_effect_text.dart';

/// Header account controls shared by the game and statistics pages.
class AccountBadge extends StatelessWidget {
  const AccountBadge({
    this.keyPrefix = 'account',
    this.accountButtonKey,
    this.avatarKey,
    this.settingsButtonKey,
    this.logoutButtonKey,
    this.onOpenProfile,
    this.onOpenSettings,
    this.onLogout,
    super.key,
  });

  final String keyPrefix;
  final Key? accountButtonKey;
  final Key? avatarKey;
  final Key? settingsButtonKey;
  final Key? logoutButtonKey;
  final Future<void> Function()? onOpenProfile;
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
        icon: Icon(
          Icons.exit_to_app,
          color: AppPalette.of(context).onBackground,
          size: 23,
        ),
      );
    }

    final avatar = accountAvatarImage(profile.displayAvatar);

    Future<void> openAccount(AccountTab tab) async {
      final override = tab == AccountTab.profile
          ? onOpenProfile
          : onOpenSettings;
      if (override != null) {
        await override();
        return;
      }
      if (!context.mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => AccountPage(initialTab: tab)),
      );
    }

    Future<void> openProfile() => openAccount(AccountTab.profile);

    Future<void> openSettings() async {
      if (onOpenSettings != null) {
        await onOpenSettings!();
        return;
      }
      await openAccount(AccountTab.preferences);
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
          key: accountButtonKey ?? ValueKey('$keyPrefix-account-button'),
          onTap: openProfile,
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
                      color: AppPalette.of(context).isOrbital
                          ? AppPalette.of(context).surfaceBright
                          : const Color(0xFF101027),
                      border: Border.all(
                        color: AppPalette.of(context).isOrbital
                            ? AppPalette.of(context).outline
                            : const Color(0xFF4867E8),
                        width: 2,
                      ),
                    ),
                    child: ClipOval(
                      child: avatar == null
                          ? Icon(
                              Icons.person,
                              color: AppPalette.of(context).onBackground,
                              size: 21,
                            )
                          : Image(
                              image: avatar,
                              key: ValueKey(
                                '${profile.id}:${profile.displayAvatar}',
                              ),
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => Icon(
                                Icons.person,
                                color: AppPalette.of(context).onBackground,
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
                child: NameEffectText(
                  profile.username,
                  itemId: profile.nameColor,
                  overflow: TextOverflow.ellipsis,
                  maxLines: 1,
                  style: GoogleFonts.roboto(
                    color: AppPalette.of(context).onBackground,
                    fontSize: 16,
                  ),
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
          icon: Icon(
            Icons.settings,
            color: AppPalette.of(context).onBackground,
            size: 22,
          ),
        ),
        IconButton(
          key: logoutButtonKey ?? ValueKey('$keyPrefix-logout-button'),
          tooltip: l10n.logoutTooltip,
          visualDensity: VisualDensity.compact,
          onPressed: logout,
          icon: Icon(
            Icons.exit_to_app,
            color: AppPalette.of(context).onBackground,
            size: 23,
          ),
        ),
      ],
    );
  }
}
