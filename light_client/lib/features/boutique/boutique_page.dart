import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../auth/auth_scope.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import '../wallet/wallet_api.dart';
import '../wallet/wallet_balance.dart';
import '../wallet/wallet_scope.dart';
import 'boutique_item.dart';
import 'boutique_state.dart';
import 'name_effect_text.dart';

class BoutiquePage extends StatefulWidget {
  const BoutiquePage({this.boutiqueState, super.key});

  /// An injected state belongs to its caller; production builds one on the
  /// app's wallet.
  final BoutiqueState? boutiqueState;

  @override
  State<BoutiquePage> createState() => _BoutiquePageState();
}

class _BoutiquePageState extends State<BoutiquePage> {
  BoutiqueState? _ownedBoutique;
  BoutiqueItemType _activeSection = BoutiqueItemType.gameAvatar;

  BoutiqueState get _boutique =>
      widget.boutiqueState ??
      (_ownedBoutique ??= BoutiqueState(
        wallet: WalletScope.of(context),
        auth: AuthScope.of(context),
      ));

  @override
  void dispose() {
    _ownedBoutique?.dispose();
    super.dispose();
  }

  // Refused on the spot when the balance is visibly too low; the server
  // checks it again anyway.
  Future<void> _requestPurchase(BoutiqueItem item) async {
    final l10n = AppLocalizations.of(context);
    if (_boutique.isPurchasing) return;
    if (!_boutique.canAfford(item)) {
      await showPixelAlert<void>(
        context,
        message: l10n.boutiqueErrorInsufficientFunds,
      );
      return;
    }
    final confirmed = await showPixelAlert<bool>(
      context,
      message: l10n.boutiqueConfirmPurchase(item.name, item.price),
      type: PixelAlertType.info,
      buttons: {l10n.cancelButton: false, l10n.confirmButton: true},
    );
    if (confirmed != true) return;
    final error = await _boutique.buy(item);
    if (error == null || !mounted) return;
    await showPixelAlert<void>(context, message: _purchaseError(l10n, error));
  }

  Future<void> _equip(Future<bool> Function() operation) async {
    final l10n = AppLocalizations.of(context);
    if (await operation() || !mounted) return;
    await showPixelAlert<void>(context, message: l10n.boutiqueErrorEquipFailed);
  }

  String _purchaseError(AppLocalizations l10n, WalletErrorCode error) =>
      switch (error) {
        WalletErrorCode.insufficientFunds =>
          l10n.boutiqueErrorInsufficientFunds,
        WalletErrorCode.itemAlreadyOwned => l10n.boutiqueErrorAlreadyOwned,
        WalletErrorCode.unknownItem => l10n.boutiqueErrorUnknownItem,
        WalletErrorCode.failed => l10n.boutiqueErrorFailed,
      };

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return GameSelectionScaffold(
      title: l10n.boutiqueTitle,
      showAccountBadge: true,
      child: AnimatedBuilder(
        animation: _boutique,
        builder: (context, _) => SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 920),
              child: _BoutiqueBox(
                child: Column(
                  children: [
                    _BalanceRow(label: l10n.boutiqueBalanceHeading),
                    const SizedBox(height: 16),
                    TutorialTarget(
                      spot: TutorialSpot.boutiqueTabs,
                      child: _SectionTabs(
                        active: _activeSection,
                        onSelected: (section) =>
                            setState(() => _activeSection = section),
                      ),
                    ),
                    const SizedBox(height: 16),
                    _ItemGrid(
                      items: _boutique.itemsByType(_activeSection),
                      boutique: _boutique,
                      onBuy: _requestPurchase,
                      onEquip: (item) => _equip(() => _boutique.equip(item)),
                      onUnequip: () => _equip(_boutique.unequipNameColor),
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

/// Mirrors heavy's `.boutique-page` container: a single centered glass panel
/// holding the notice, tabs and item grid together, instead of leaving them
/// stacked loose against the background.
class _BoutiqueBox extends StatelessWidget {
  const _BoutiqueBox({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    final glassAlphaMult = Theme.of(context).brightness == Brightness.dark
        ? 1.0
        : 0.3;
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: palette.panelFill(0.78 * glassAlphaMult),
        border: Border.all(color: palette.panelStroke(0.55), width: 2),
        borderRadius: BorderRadius.circular(14),
      ),
      child: child,
    );
  }
}

/// Mirrors heavy's `.balance-row`: the heading next to the coin pill.
class _BalanceRow extends StatelessWidget {
  const _BalanceRow({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Text(
          label,
          style: TextStyle(
            color: AppPalette.of(context).onBackgroundMuted,
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(width: 14),
        const WalletBalance(),
      ],
    );
  }
}

class _SectionTabs extends StatelessWidget {
  const _SectionTabs({required this.active, required this.onSelected});

  final BoutiqueItemType active;
  final ValueChanged<BoutiqueItemType> onSelected;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final labels = {
      BoutiqueItemType.gameAvatar: l10n.boutiqueTabGameAvatar,
      BoutiqueItemType.profileAvatar: l10n.boutiqueTabProfileAvatar,
      BoutiqueItemType.nameColor: l10n.boutiqueTabNameColor,
    };
    final entries = labels.entries.toList();
    return Row(
      children: [
        for (final (index, entry) in entries.indexed) ...[
          if (index > 0) const SizedBox(width: 10),
          Expanded(
            child: _TabButton(
              buttonKey: ValueKey('boutique-tab-${entry.key.name}'),
              label: entry.value,
              isActive: entry.key == active,
              onPressed: () => onSelected(entry.key),
            ),
          ),
        ],
      ],
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.buttonKey,
    required this.label,
    required this.isActive,
    required this.onPressed,
  });

  final Key buttonKey;
  final String label;
  final bool isActive;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return SizedBox(
      width: double.infinity,
      child: ElevatedButton(
        key: buttonKey,
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: isActive
              ? AppPalette.of(context).action
              : palette.onBackground.withValues(alpha: 0.08),
          foregroundColor: isActive ? AppTheme.white : palette.onBackground,
          elevation: 0,
          minimumSize: const Size.fromHeight(44),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
            side: BorderSide(color: AppPalette.of(context).primary, width: 2),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          textStyle: const TextStyle(fontWeight: FontWeight.bold),
        ),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(label, maxLines: 1),
        ),
      ),
    );
  }
}

class _ItemGrid extends StatelessWidget {
  const _ItemGrid({
    required this.items,
    required this.boutique,
    required this.onBuy,
    required this.onEquip,
    required this.onUnequip,
  });

  final List<BoutiqueItem> items;
  final BoutiqueState boutique;
  final ValueChanged<BoutiqueItem> onBuy;
  final ValueChanged<BoutiqueItem> onEquip;
  final VoidCallback onUnequip;

  // Mirrors heavy's `repeat(auto-fill, minmax(190px, 1fr))`: as many equal,
  // flexible columns as fit at >=190px each, instead of fixed-width cards
  // that leave the row narrower than the tabs above it.
  static const _minColumnWidth = 190.0;
  static const _spacing = 16.0;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final rawCount =
            ((constraints.maxWidth + _spacing) / (_minColumnWidth + _spacing))
                .floor();
        final crossAxisCount = rawCount.clamp(1, items.length.clamp(1, 999));
        Widget card(BoutiqueItem item) => _ItemCard(
          item: item,
          owned: boutique.isOwned(item.id),
          equipped: boutique.isEquipped(item),
          canEquip: boutique.canEquip(item),
          busy: boutique.isEquipping,
          onBuy: onBuy,
          onEquip: onEquip,
          onUnequip: onUnequip,
        );
        // Rows as tall as their tallest card, like the heavy client's grid:
        // fixed square cells left no room under the Unequip button.
        return Column(
          children: [
            for (
              var start = 0;
              start < items.length;
              start += crossAxisCount
            ) ...[
              if (start > 0) const SizedBox(height: _spacing),
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var column = 0; column < crossAxisCount; column++) ...[
                      if (column > 0) const SizedBox(width: _spacing),
                      Expanded(
                        child: start + column < items.length
                            ? card(items[start + column])
                            : const SizedBox.shrink(),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}

class _ItemCard extends StatelessWidget {
  const _ItemCard({
    required this.item,
    required this.owned,
    required this.equipped,
    required this.canEquip,
    required this.busy,
    required this.onBuy,
    required this.onEquip,
    required this.onUnequip,
  });

  final BoutiqueItem item;
  final bool owned;
  final bool equipped;
  final bool canEquip;
  final bool busy;
  final ValueChanged<BoutiqueItem> onBuy;
  final ValueChanged<BoutiqueItem> onEquip;
  final VoidCallback onUnequip;

  static const _gold = Color(0xFFFFD60A);
  static const _bought = Color(0xFF43EEB2);
  // The heavy client's `.equip-button`: padding 8px 14px, bold 0.85rem.
  static const _compactButtonPadding = EdgeInsets.symmetric(
    horizontal: 14,
    vertical: 8,
  );
  static const _compactButtonText = TextStyle(
    fontSize: 13.6,
    fontWeight: FontWeight.bold,
  );

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final glassAlphaMult = Theme.of(context).brightness == Brightness.dark
        ? 1.0
        : 0.3;
    return Container(
      // 12px under the last button (Unequip / Equip / price).
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 12),
      decoration: BoxDecoration(
        color: palette.panelFill(0.6 * glassAlphaMult),
        border: Border.all(
          color: owned ? _gold : palette.panelStroke(0.7),
          width: owned ? 2 : 1,
        ),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _Preview(item: item),
          const SizedBox(height: 10),
          Text(
            item.name,
            textAlign: TextAlign.center,
            style: TextStyle(
              color: palette.onBackground,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 10),
          if (owned && equipped) ...[
            _Badge(
              key: ValueKey('boutique-equipped-${item.id}'),
              label: l10n.boutiqueEquipped,
              color: _gold,
              textColor: const Color(0xFF1A1A2E),
            ),
            if (item.type == BoutiqueItemType.nameColor) ...[
              const SizedBox(height: 6),
              // Same look as the heavy client's `.equip-button.secondary`.
              OutlinedButton(
                key: ValueKey('boutique-unequip-${item.id}'),
                onPressed: busy ? null : onUnequip,
                style: OutlinedButton.styleFrom(
                  foregroundColor: palette.onBackground,
                  side: const BorderSide(color: _bought, width: 2),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                  textStyle: _compactButtonText,
                  padding: _compactButtonPadding,
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: Text(l10n.boutiqueUnequip),
              ),
            ],
          ] else if (owned && canEquip)
            ElevatedButton(
              key: ValueKey('boutique-equip-${item.id}'),
              onPressed: busy ? null : () => onEquip(item),
              style: ElevatedButton.styleFrom(
                // The heavy client's --neon-blue.
                backgroundColor: _bought,
                foregroundColor: AppTheme.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                ),
                // Compact like the heavy client's: the theme's 52px full-width
                // default overflowed the square card.
                textStyle: _compactButtonText,
                padding: _compactButtonPadding,
                minimumSize: Size.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(l10n.boutiqueEquip),
            )
          else if (owned)
            Container(
              key: ValueKey('boutique-bought-${item.id}'),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
              decoration: BoxDecoration(
                color: _bought,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                l10n.boutiqueBought,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.bold,
                ),
              ),
            )
          else
            ElevatedButton(
              key: ValueKey('boutique-price-${item.id}'),
              onPressed: () => onBuy(item),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppPalette.of(context).action,
                foregroundColor: AppTheme.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                  side: BorderSide(
                    color: AppPalette.of(context).action,
                    width: 2,
                  ),
                ),
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 8,
                ),
                textStyle: const TextStyle(fontWeight: FontWeight.bold),
              ),
              child: Text(l10n.boutiquePriceLabel(item.price)),
            ),
        ],
      ),
    );
  }
}

class _Preview extends StatelessWidget {
  const _Preview({required this.item});

  final BoutiqueItem item;

  @override
  Widget build(BuildContext context) {
    final previewAsset = item.previewAsset;
    if (previewAsset != null) {
      return Container(
        width: 72,
        height: 72,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: _ItemCard._gold, width: 3),
          // Outer blur only, so the glow doesn't show through transparent
          // avatar pixels (matches the CSS box-shadow on the heavy client).
          boxShadow: [
            BoxShadow(
              color: _ItemCard._gold.withValues(alpha: 0.5),
              blurRadius: 10,
              blurStyle: BlurStyle.outer,
            ),
          ],
        ),
        child: ClipOval(child: Image.asset(previewAsset, fit: BoxFit.cover)),
      );
    }
    return Container(
      width: 72,
      height: 72,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppPalette.of(context).panelFill(0.4),
        border: Border.all(color: _ItemCard._gold, width: 3),
        boxShadow: [
          BoxShadow(
            color: _ItemCard._gold.withValues(alpha: 0.5),
            blurRadius: 10,
          ),
        ],
      ),
      child: NameEffectText(
        'Aa',
        itemId: item.id,
        style: const TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.bold,
          fontSize: 22,
        ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge({
    required this.label,
    required this.color,
    required this.textColor,
    super.key,
  });

  final String label;
  final Color color;
  final Color textColor;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(
      label,
      style: TextStyle(color: textColor, fontWeight: FontWeight.bold),
    ),
  );
}
