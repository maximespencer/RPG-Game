import 'package:flutter/material.dart';

import '../creation/creation_page.dart';
import '../join/join_game_page.dart';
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
          color: AppTheme.white,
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
              label: 'Joindre une partie',
              onPressed: () => _openPage(context, const JoinGamePage()),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(8),
            child: _MainButton(
              key: const ValueKey('create-game-button'),
              label: 'Créer une partie',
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

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 20, left: 16, right: 16),
      child: Column(
        children: [
          const Text(
            'Équipe 404',
            style: TextStyle(
              color: AppTheme.white,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 4),
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              for (var index = 1; index <= 6; index++) ...[
                Text(
                  'Membre #$index',
                  style: TextStyle(
                    color: index.isEven ? AppTheme.lightBlue : AppTheme.purple,
                  ),
                ),
                if (index < 6)
                  const Text(', ', style: TextStyle(color: AppTheme.white)),
              ],
            ],
          ),
        ],
      ),
    );
  }
}
