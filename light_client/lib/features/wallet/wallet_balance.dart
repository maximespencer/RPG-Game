import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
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
  const WalletBalance({this.onPressed, super.key});

  final VoidCallback? onPressed;

  static const _coinColor = Color(0xFFFFD60A);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final shown = WalletScope.maybeOf(context)?.balance?.toString() ?? '…';
    return Semantics(
      button: onPressed != null,
      onTap: onPressed,
      label: onPressed == null
          ? l10n.walletBalanceSemantics(shown)
          : '${l10n.boutiqueTitle} — ${l10n.walletBalanceSemantics(shown)}',
      excludeSemantics: true,
      child: Tooltip(
        message: onPressed == null
            ? l10n.walletBalanceLabel
            : l10n.boutiqueTitle,
        child: Container(
          key: const ValueKey('wallet-balance'),
          height: 56,
          constraints: const BoxConstraints(minWidth: 56),
          decoration: BoxDecoration(
            color: palette.panelFill(0.8),
            border: Border.all(color: AppPalette.of(context).primary, width: 2),
            borderRadius: BorderRadius.circular(28),
            boxShadow: [
              BoxShadow(color: AppPalette.of(context).primary, blurRadius: 14),
            ],
          ),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              onTap: onPressed,
              borderRadius: BorderRadius.circular(28),
              child: Padding(
                padding: const EdgeInsets.only(left: 14, right: 18),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (onPressed != null) ...[
                      Icon(
                        Icons.storefront,
                        size: 30,
                        color: palette.onBackground,
                      ),
                      const SizedBox(width: 8),
                    ],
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
          ),
        ),
      ),
    );
  }
}
