import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import 'boutique_item.dart';
import 'boutique_state.dart';

class BoutiquePage extends StatefulWidget {
  const BoutiquePage({this.boutiqueState, super.key});

  /// An injected state belongs to its caller; production owns a single state.
  final BoutiqueState? boutiqueState;

  @override
  State<BoutiquePage> createState() => _BoutiquePageState();
}

class _BoutiquePageState extends State<BoutiquePage> {
  late final BoutiqueState _boutique;
  BoutiqueItemType _activeSection = BoutiqueItemType.gameAvatar;

  @override
  void initState() {
    super.initState();
    _boutique = widget.boutiqueState ?? BoutiqueState();
  }

  @override
  void dispose() {
    if (widget.boutiqueState == null) _boutique.dispose();
    super.dispose();
  }

  Future<void> _requestPurchase(BoutiqueItem item) async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showPixelAlert<bool>(
      context,
      message: l10n.boutiqueConfirmPurchase(item.name, item.price),
      type: PixelAlertType.info,
      buttons: {l10n.cancelButton: false, l10n.confirmButton: true},
    );
    if (confirmed == true) _boutique.buy(item);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return GameSelectionScaffold(
      title: l10n.boutiqueTitle,
      child: AnimatedBuilder(
        animation: _boutique,
        builder: (context, _) => SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              _Notice(text: l10n.boutiqueComingSoonNotice),
              const SizedBox(height: 16),
              _SectionTabs(
                active: _activeSection,
                onSelected: (section) =>
                    setState(() => _activeSection = section),
              ),
              const SizedBox(height: 16),
              _ItemGrid(
                items: _boutique.itemsByType(_activeSection),
                isOwned: _boutique.isOwned,
                onBuy: _requestPurchase,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        border: Border.all(color: palette.glassBorder.withValues(alpha: 0.7)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        textAlign: TextAlign.center,
        style: TextStyle(color: palette.onBackgroundMuted, fontSize: 13),
      ),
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
    return Wrap(
      alignment: WrapAlignment.center,
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final entry in labels.entries)
          _TabButton(
            buttonKey: ValueKey('boutique-tab-${entry.key.name}'),
            label: entry.value,
            isActive: entry.key == active,
            onPressed: () => onSelected(entry.key),
          ),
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
    final glassAlphaMult = Theme.of(context).brightness == Brightness.dark
        ? 1.0
        : 0.3;
    return Transform.translate(
      offset: isActive ? const Offset(1.5, 1.5) : Offset.zero,
      child: DecoratedBox(
        decoration: BoxDecoration(
          boxShadow: [
            BoxShadow(
              color: Colors.black,
              offset: isActive ? const Offset(1.5, 1.5) : const Offset(3, 3),
            ),
          ],
        ),
        child: ElevatedButton(
          key: buttonKey,
          onPressed: onPressed,
          style: ElevatedButton.styleFrom(
            backgroundColor: isActive
                ? AppTheme.purple
                : palette.glassBase.withValues(alpha: 0.6 * glassAlphaMult),
            foregroundColor: isActive
                ? AppTheme.white
                : palette.onBackgroundMuted,
            elevation: 0,
            shape: const RoundedRectangleBorder(
              side: BorderSide(color: Colors.black, width: 3),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
            textStyle: const TextStyle(fontWeight: FontWeight.bold),
          ),
          child: Text(label),
        ),
      ),
    );
  }
}

class _ItemGrid extends StatelessWidget {
  const _ItemGrid({
    required this.items,
    required this.isOwned,
    required this.onBuy,
  });

  final List<BoutiqueItem> items;
  final bool Function(String itemId) isOwned;
  final ValueChanged<BoutiqueItem> onBuy;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.center,
      spacing: 16,
      runSpacing: 16,
      children: [
        for (final item in items)
          _ItemCard(item: item, owned: isOwned(item.id), onBuy: onBuy),
      ],
    );
  }
}

class _ItemCard extends StatelessWidget {
  const _ItemCard({
    required this.item,
    required this.owned,
    required this.onBuy,
  });

  final BoutiqueItem item;
  final bool owned;
  final ValueChanged<BoutiqueItem> onBuy;

  static const _gold = Color(0xFFFFD60A);
  static const _bought = Color(0xFF43EEB2);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final glassAlphaMult = Theme.of(context).brightness == Brightness.dark
        ? 1.0
        : 0.3;
    return Container(
      width: 170,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: palette.glassBase.withValues(alpha: 0.6 * glassAlphaMult),
        border: Border.all(
          color: owned ? _gold : palette.glassBorder.withValues(alpha: 0.7),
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
          if (owned)
            Container(
              key: ValueKey('boutique-bought-${item.id}'),
              padding: const EdgeInsets.symmetric(
                horizontal: 14,
                vertical: 6,
              ),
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
            DecoratedBox(
              decoration: const BoxDecoration(
                boxShadow: [
                  BoxShadow(color: Colors.black, offset: Offset(3, 3)),
                ],
              ),
              child: ElevatedButton(
                key: ValueKey('boutique-price-${item.id}'),
                onPressed: () => onBuy(item),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.purple,
                  foregroundColor: AppTheme.white,
                  elevation: 0,
                  shape: const RoundedRectangleBorder(
                    side: BorderSide(color: Colors.black, width: 3),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 8,
                  ),
                  textStyle: const TextStyle(fontWeight: FontWeight.bold),
                ),
                child: Text(l10n.boutiquePriceLabel(item.price)),
              ),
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
          image: DecorationImage(
            image: AssetImage(previewAsset),
            fit: BoxFit.cover,
          ),
        ),
      );
    }
    return Container(
      width: 72,
      height: 72,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: AppPalette.of(context).glassBase.withValues(alpha: 0.4),
      ),
      child: Text(
        'Aa',
        style: TextStyle(
          color: item.colorValue,
          fontWeight: FontWeight.bold,
          fontSize: 22,
        ),
      ),
    );
  }
}
