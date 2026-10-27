import 'package:flutter/foundation.dart';

import '../auth/auth_state.dart';
import '../auth/avatar_selection.dart';
import '../wallet/wallet_api.dart';
import '../wallet/wallet_state.dart';
import 'boutique_catalog.dart';
import 'boutique_item.dart';

/// The boutique's catalog, with what the account owns and can afford read
/// from its [WalletState]: the server checks the balance and charges every
/// purchase. Profile avatars and username colors are equipped here, on the
/// [auth] profile; which owned game avatar is used is picked per match during
/// character creation.
class BoutiqueState extends ChangeNotifier {
  BoutiqueState({required this.wallet, this.auth}) {
    wallet.addListener(notifyListeners);
    auth?.addListener(notifyListeners);
  }

  final WalletState wallet;
  final AuthState? auth;
  bool isEquipping = false;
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

  bool canEquip(BoutiqueItem item) =>
      auth != null &&
      (item.type == BoutiqueItemType.profileAvatar ||
          item.type == BoutiqueItemType.nameColor) &&
      isOwned(item.id);

  bool isEquipped(BoutiqueItem item) {
    final user = auth?.user;
    if (user == null) return false;
    return switch (item.type) {
      BoutiqueItemType.nameColor => user.nameColor == item.id,
      BoutiqueItemType.profileAvatar =>
        user.customAvatarPath == null &&
            user.avatar == exclusiveProfileAvatars[item.id],
      BoutiqueItemType.gameAvatar => false,
    };
  }

  /// False when it could not be saved.
  Future<bool> equip(BoutiqueItem item) async {
    final account = auth;
    if (account == null || !canEquip(item)) return false;
    return _runEquip(() {
      if (item.type == BoutiqueItemType.nameColor) {
        return account.updateNameColor(item.id);
      }
      final path = exclusiveProfileAvatars[item.id];
      return path == null
          ? Future.value(false)
          : account.updateAvatar(PredefinedAvatar(path));
    });
  }

  /// Back to the default username color.
  Future<bool> unequipNameColor() async {
    final account = auth;
    if (account == null) return false;
    return _runEquip(() => account.updateNameColor(null));
  }

  Future<bool> _runEquip(Future<bool> Function() operation) async {
    if (isEquipping) return false;
    isEquipping = true;
    notifyListeners();
    try {
      return await operation();
    } finally {
      isEquipping = false;
      notifyListeners();
    }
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
    auth?.removeListener(notifyListeners);
    super.dispose();
  }
}
