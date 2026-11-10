import 'package:flutter/material.dart';

import '../../features/auth/account_avatar.dart';
import '../../l10n/generated/app_localizations.dart';
import '../theme/app_palette.dart';

/// A player's picture in a player card (waiting room and game), as on the
/// heavy client: a human shows its account (3.4.1.4) and, as a badge, the
/// character it picked (3.5.6.14 keeps those unique per room). A virtual
/// player has no account: its character is all there is.
class PlayerAvatarStack extends StatelessWidget {
  const PlayerAvatarStack({
    required this.playerId,
    required this.characterAsset,
    this.accountAvatar,
    this.width = 54,
    super.key,
  });

  final String playerId;

  /// The character's bundled `assets/avatars/…` image.
  final String characterAsset;

  /// The account's avatar as the server sends it, null for a virtual player.
  final String? accountAvatar;
  final double width;

  @override
  Widget build(BuildContext context) {
    final account = accountAvatarImage(accountAvatar);
    Widget framed(Widget child) => Container(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: AppPalette.of(context).outline, width: 2),
      ),
      child: child,
    );
    return SizedBox(
      width: width,
      height: double.infinity,
      child: account == null
          ? framed(Image.asset(characterAsset, fit: BoxFit.cover))
          : Stack(
              clipBehavior: Clip.none,
              fit: StackFit.expand,
              children: [
                framed(
                  Image(
                    key: ValueKey('account-avatar-$playerId'),
                    image: account,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const Icon(Icons.person, color: Colors.black54),
                  ),
                ),
                Positioned(
                  // Inside the card's bottom edge, as on the heavy client.
                  right: -8,
                  bottom: 2,
                  child: Semantics(
                    label: AppLocalizations.of(context).characterAvatarLabel,
                    image: true,
                    child: CircleAvatar(
                      key: ValueKey('character-avatar-$playerId'),
                      radius: 13,
                      backgroundColor: Colors.black,
                      child: CircleAvatar(
                        radius: 11,
                        backgroundColor: Colors.white,
                        backgroundImage: AssetImage(characterAsset),
                      ),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
