import 'package:flutter/foundation.dart';

import 'boutique_catalog.dart';
import 'boutique_item.dart';

/// Local-only boutique state: no server/wallet exists yet (see TODO on
/// [buy]), so ownership lives only for the lifetime of this instance and is
/// not persisted. Replace with real API/wallet calls once the backend lands.
/// Which owned game-avatar is used is picked per match during character
/// creation, not here (also deferred).
class BoutiqueState extends ChangeNotifier {
  final List<BoutiqueItem> catalog = boutiqueCatalog;
  final Set<String> _ownedIds = {};

  List<BoutiqueItem> itemsByType(BoutiqueItemType type) =>
      catalog.where((item) => item.type == type).toList();

  bool isOwned(String itemId) => _ownedIds.contains(itemId);

  // TODO(currency): this unconditionally grants the item. Once the
  // teammate's wallet service exists, check/deduct the balance here before
  // adding to `_ownedIds`.
  void buy(BoutiqueItem item) {
    if (isOwned(item.id)) return;
    _ownedIds.add(item.id);
    notifyListeners();
  }
}
