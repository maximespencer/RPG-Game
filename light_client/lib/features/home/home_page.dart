import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../account/account_page.dart';
import '../auth/auth_scope.dart';
import '../auth/registration_rules.dart';
import '../auth/user_profile.dart';
import '../creation/creation_page.dart';
import '../join/join_game_page.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/space_background.dart';

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SpaceBackground(
        child: SafeArea(
          child: LayoutBuilder(
            builder: (context, constraints) {
              final isMobile = constraints.maxWidth < 760;
              return SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      const _AccountActions(),
                      const _Title(),
                      const _ShipImage(),
                      _MainActions(isMobile: isMobile),
                      const _Footer(),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _AccountActions extends StatelessWidget {
  const _AccountActions();

  static void _openAccountPage(BuildContext context, AccountTab tab) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => AccountPage(initialTab: tab)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.of(context);
    final user = auth.user;
    final l10n = AppLocalizations.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Flexible(
            child: InkWell(
              key: const ValueKey('account-profile-link'),
              onTap: () => _openAccountPage(context, AccountTab.profile),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Flexible(
                    child: Text(
                      user?.username ?? '',
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppPalette.of(context).onBackground,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (user != null) _AccountAvatar(profile: user),
                ],
              ),
            ),
          ),
          const SizedBox(width: 8),
          IconButton(
            key: const ValueKey('settings-button'),
            tooltip: l10n.settingsTooltip,
            onPressed: () => _openAccountPage(context, AccountTab.preferences),
            icon: const Icon(Icons.settings),
          ),
          IconButton(
            key: const ValueKey('logout-button'),
            tooltip: l10n.logoutTooltip,
            onPressed: auth.logout,
            icon: const Icon(Icons.exit_to_app),
          ),
        ],
      ),
    );
  }
}

class _AccountAvatar extends StatelessWidget {
  const _AccountAvatar({required this.profile});

  final UserProfile profile;

  @override
  Widget build(BuildContext context) {
    // A captured photo takes priority; otherwise fall back to the predefined
    // avatar (Supabase keeps the heavy client's path, Flutter bundles the
    // same images in assets/avatars). An unknown avatar uses a placeholder.
    final customUrl = profile.customAvatarUrl;
    final index = RegistrationRules.avatars.indexOf(profile.avatar);
    const placeholder = Icon(Icons.person, color: AppTheme.lightBlue);
    final ImageProvider? image = customUrl != null
        ? NetworkImage(customUrl)
        : index < 0
        ? null
        : AssetImage('assets/avatars/avatar${index + 1}.webp');
    return Semantics(
      key: const ValueKey('account-avatar'),
      image: true,
      label: AppLocalizations.of(context)
          .avatarSemanticLabelOf(profile.username),
      child: ExcludeSemantics(
        child: Container(
          width: 48,
          height: 48,
          padding: const EdgeInsets.all(2),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppTheme.darkBlue,
            border: Border.all(color: AppTheme.lightBlue, width: 2),
          ),
          child: ClipOval(
            child: image == null
                ? placeholder
                : Image(
                    image: image,
                    key: ValueKey(
                      '${profile.id}:${customUrl ?? profile.avatar}',
                    ),
                    fit: BoxFit.cover,
                    errorBuilder: (context, error, stackTrace) => placeholder,
                  ),
          ),
        ),
      ),
    );
  }
}

class _Title extends StatelessWidget {
  const _Title();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 28),
      child: Text(
        'INVASION',
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.displayLarge?.copyWith(
          color: AppPalette.of(context).onBackground,
          fontFamily: 'monospace',
          fontWeight: FontWeight.w900,
          fontSize: 60,
          letterSpacing: 6,
          shadows: const [
            Shadow(color: AppTheme.midBlue, blurRadius: 5),
            Shadow(color: AppTheme.midBlue, blurRadius: 10),
            Shadow(color: AppTheme.midBlue, blurRadius: 20),
            Shadow(color: AppTheme.midBlue, blurRadius: 40),
          ],
        ),
      ),
    );
  }
}

class _ShipImage extends StatelessWidget {
  const _ShipImage();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24),
      child: Image.asset(
        'assets/background-images/spaceship.gif',
        width: 220,
        height: 160,
        fit: BoxFit.contain,
      ),
    );
  }
}

class _MainActions extends StatelessWidget {
  const _MainActions({required this.isMobile});

  final bool isMobile;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
      child: Flex(
        direction: isMobile ? Axis.vertical : Axis.horizontal,
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Padding(
            padding: const EdgeInsets.all(8),
            child: _MainButton(
              key: const ValueKey('join-game-button'),
              label: l10n.joinGameButton,
              onPressed: () => _openPage(context, const JoinGamePage()),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: _MainButton(
              key: const ValueKey('create-game-button'),
              label: l10n.createGameButton,
              onPressed: () => _openPage(context, const CreationPage()),
            ),
          ),
        ],
      ),
    );
  }

  void _openPage(BuildContext context, Widget page) {
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
  }
}

class _MainButton extends StatelessWidget {
  const _MainButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 220,
      height: 90,
      child: DecoratedBox(
        decoration: BoxDecoration(
          image: const DecorationImage(
            image: AssetImage('assets/button-images/large-button-1.png'),
            fit: BoxFit.cover,
          ),
          border: Border.all(color: AppTheme.midBlue, width: 2),
          borderRadius: BorderRadius.circular(8),
          boxShadow: const [BoxShadow(color: AppTheme.midBlue, blurRadius: 20)],
        ),
        child: TextButton(
          onPressed: onPressed,
          style: TextButton.styleFrom(
            foregroundColor: AppTheme.lightBlue,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontFamily: 'monospace',
              fontWeight: FontWeight.bold,
              fontSize: 18,
              letterSpacing: 1.8,
            ),
          ),
        ),
      ),
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer();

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
    return Padding(
      padding: const EdgeInsets.only(bottom: 20, left: 16, right: 16),
      child: Column(
        children: [
          Text(
            AppLocalizations.of(context).teamLabel,
            style: TextStyle(
              color: AppPalette.of(context).onBackground,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 4),
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              for (final (index, name) in _memberNames.indexed) ...[
                Text(
                  name,
                  style: TextStyle(
                    color: index.isEven
                        ? AppPalette.of(context).footerAccentAlt
                        : AppPalette.of(context).footerAccent,
                  ),
                ),
                if (index < _memberNames.length - 1)
                  Text(
                    ', ',
                    style: TextStyle(
                      color: AppPalette.of(context).onBackground,
                    ),
                  ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
