import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../auth/auth_scope.dart';
import '../boutique/boutique_page.dart';
import '../creation/creation_page.dart';
import '../friends/friends_page.dart';
import '../friends/friends_scope.dart';
import '../join/join_game_page.dart';
import '../tutorial/tutorial_controller.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import '../wallet/wallet_balance.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/account_badge.dart';
import '../../shared/widgets/space_background.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  @override
  void initState() {
    super.initState();
    // The app is re-keyed on every login, so this runs once per session. The
    // tutorial saves its first step as soon as it opens, which is what keeps
    // it from coming back on the next login (SRS 3.10.1.1).
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (AuthScope.of(context).user?.hasStartedTutorial == false) {
        TutorialScope.read(context)?.start();
      }
    });
  }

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

  @override
  Widget build(BuildContext context) {
    final friends = FriendsScope.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        children: [
          _FriendsButton(
            count: friends.pendingIncomingCount,
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const FriendsPage()),
            ),
          ),
          const SizedBox(width: 16),
          _BoutiqueButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const BoutiquePage()),
            ),
          ),
          const SizedBox(width: 16),
          const WalletBalance(),
          const SizedBox(width: 16),
          const Expanded(
            child: Align(
              alignment: Alignment.centerRight,
              child: AccountBadge(
                keyPrefix: 'home',
                accountButtonKey: ValueKey('account-profile-link'),
                avatarKey: ValueKey('account-avatar'),
                settingsButtonKey: ValueKey('settings-button'),
                logoutButtonKey: ValueKey('logout-button'),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FriendsButton extends StatelessWidget {
  const _FriendsButton({required this.count, required this.onPressed});

  final int count;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Semantics(
      button: true,
      label: count > 0 ? l10n.friendsPendingCount(count) : l10n.friendsTitle,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: AppPalette.of(context).panelFill(0.8),
              border: Border.all(
                color: AppPalette.of(context).primary,
                width: 2,
              ),
              boxShadow: [
                BoxShadow(
                  color: AppPalette.of(context).primary,
                  blurRadius: 14,
                ),
              ],
            ),
            child: IconButton(
              key: const ValueKey('friends-button'),
              tooltip: l10n.friendsTitle,
              onPressed: onPressed,
              icon: const Icon(Icons.group, size: 30),
            ),
          ),
          if (count > 0)
            Positioned(
              top: -6,
              right: -6,
              child: ExcludeSemantics(
                child: Container(
                  key: const ValueKey('friends-count-badge'),
                  constraints: const BoxConstraints(
                    minWidth: 24,
                    minHeight: 24,
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 5),
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: Color(0xFFF72585),
                    shape: BoxShape.circle,
                    boxShadow: [
                      BoxShadow(color: Color(0xFFF72585), blurRadius: 12),
                    ],
                  ),
                  child: Text(
                    '$count',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _BoutiqueButton extends StatelessWidget {
  const _BoutiqueButton({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Semantics(
      button: true,
      label: l10n.boutiqueTitle,
      child: Container(
        width: 56,
        height: 56,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: AppPalette.of(context).panelFill(0.8),
          border: Border.all(color: AppPalette.of(context).primary, width: 2),
          boxShadow: [
            BoxShadow(color: AppPalette.of(context).primary, blurRadius: 14),
          ],
        ),
        child: IconButton(
          key: const ValueKey('boutique-button'),
          tooltip: l10n.boutiqueTitle,
          onPressed: onPressed,
          icon: const Icon(Icons.storefront, size: 30),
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
          shadows: AppPalette.of(context).isOrbital
              ? [
                  Shadow(
                    color: AppPalette.of(context).energy.withValues(alpha: 0.4),
                    offset: const Offset(3, 3),
                  ),
                  Shadow(
                    color: AppPalette.of(context).solar.withValues(alpha: 0.22),
                    offset: const Offset(6, 6),
                  ),
                ]
              : [
                  Shadow(color: AppPalette.of(context).primary, blurRadius: 5),
                  Shadow(color: AppPalette.of(context).primary, blurRadius: 10),
                  Shadow(color: AppPalette.of(context).primary, blurRadius: 20),
                  Shadow(color: AppPalette.of(context).primary, blurRadius: 40),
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
      child: TutorialTarget(
        spot: TutorialSpot.homeGameButtons,
        child: Flex(
          direction: isMobile ? Axis.vertical : Axis.horizontal,
          // Hugs the buttons, so the tutorial lights them and not the row.
          mainAxisSize: MainAxisSize.min,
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
          image: AppPalette.of(context).isOrbital
              ? null
              : const DecorationImage(
                  image: AssetImage('assets/button-images/large-button-1.png'),
                  fit: BoxFit.cover,
                ),
          gradient: AppPalette.of(context).isOrbital
              ? LinearGradient(
                  colors: [
                    AppPalette.of(context).action,
                    AppPalette.of(context).actionStrong,
                  ],
                )
              : null,
          border: Border.all(color: AppPalette.of(context).primary, width: 2),
          borderRadius: BorderRadius.circular(8),
          boxShadow: [
            BoxShadow(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).shadow
                  : AppPalette.of(context).primary,
              blurRadius: AppPalette.of(context).isOrbital ? 0 : 20,
              offset: AppPalette.of(context).isOrbital
                  ? const Offset(5, 5)
                  : Offset.zero,
            ),
          ],
        ),
        child: TextButton(
          onPressed: onPressed,
          style: TextButton.styleFrom(
            foregroundColor: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).onAction
                : AppTheme.lightBlue,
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
