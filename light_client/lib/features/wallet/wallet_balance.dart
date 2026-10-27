import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import 'wallet_api.dart';
import 'wallet_scope.dart';

/// What [reward] paid, as told at the end of a game.
String rewardMessage(AppLocalizations l10n, GameReward reward) {
  final prize = reward.isWinner
      ? l10n.walletVictoryReward(reward.amount)
      : l10n.walletConsolationReward(reward.amount);
  return reward.entryFeeShare > 0
      ? '$prize ${l10n.walletEntryFeeShare(reward.entryFeeShare)}'
      : prize;
}

/// The account's coins, rebuilt as soon as the server reports a gain or a
/// purchase. Mirrors heavy's `app-wallet-balance` pill.
class WalletBalance extends StatelessWidget {
  const WalletBalance({super.key});

  static const _coinColor = Color(0xFFFFD60A);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final shown = WalletScope.maybeOf(context)?.balance?.toString() ?? '…';
    return Semantics(
      label: l10n.walletBalanceSemantics(shown),
      excludeSemantics: true,
      child: Tooltip(
        message: l10n.walletBalanceLabel,
        child: Container(
          key: const ValueKey('wallet-balance'),
          height: 56,
          constraints: const BoxConstraints(minWidth: 56),
          padding: const EdgeInsets.only(left: 14, right: 18),
          decoration: BoxDecoration(
            color: palette.glassBase.withValues(alpha: 0.8),
            border: Border.all(color: AppTheme.midBlue, width: 2),
            borderRadius: BorderRadius.circular(28),
            boxShadow: const [
              BoxShadow(color: AppTheme.midBlue, blurRadius: 14),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.toll, size: 28, color: _coinColor),
              const SizedBox(width: 8),
              Text(
                shown,
                key: const ValueKey('wallet-balance-amount'),
                style: TextStyle(
                  color: palette.onBackground,
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.bold,
                  fontSize: 20,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
