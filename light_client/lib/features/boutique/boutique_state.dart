import 'package:flutter/foundation.dart';

import '../wallet/wallet_api.dart';
import '../wallet/wallet_state.dart';
import 'boutique_catalog.dart';
import 'boutique_item.dart';

/// The boutique's catalog, with what the account owns and can afford read
/// from its [WalletState]: the server checks the balance and charges every
/// purchase. Which owned game avatar is used is picked per match during
/// character creation, not here.
class BoutiqueState extends ChangeNotifier {
  BoutiqueState({required this.wallet}) {
    wallet.addListener(notifyListeners);
  }

  final WalletState wallet;
  final List<BoutiqueItem> catalog = boutiqueCatalog;
  bool isPurchasing = false;

  int? get balance => wallet.balance;

  List<BoutiqueItem> itemsByType(BoutiqueItemType type) =>
      catalog.where((item) => item.type == type).toList();

  bool isOwned(String itemId) => wallet.isOwned(itemId);

  bool canAfford(BoutiqueItem item) {
    final current = balance;
    return current != null && current >= item.price;
  }

  /// Null once bought, otherwise why it was not.
  Future<WalletErrorCode?> buy(BoutiqueItem item) async {
    if (isPurchasing) return WalletErrorCode.failed;
    isPurchasing = true;
    notifyListeners();
    try {
      return await wallet.purchase(item.id);
    } finally {
      isPurchasing = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    wallet.removeListener(notifyListeners);
    super.dispose();
  }
}
