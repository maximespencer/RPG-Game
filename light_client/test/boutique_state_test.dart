import 'package:flutter_application_1/features/boutique/boutique_item.dart';
import 'package:flutter_application_1/features/boutique/boutique_state.dart';
import 'package:flutter_test/flutter_test.dart';

const _itemsPerType = 4;

void main() {
  late BoutiqueState state;

  setUp(() => state = BoutiqueState());

  test('seeds the catalog with 4 items per type', () {
    expect(
      state.itemsByType(BoutiqueItemType.gameAvatar).length,
      _itemsPerType,
    );
    expect(
      state.itemsByType(BoutiqueItemType.profileAvatar).length,
      _itemsPerType,
    );
    expect(
      state.itemsByType(BoutiqueItemType.nameColor).length,
      _itemsPerType,
    );
  });

  test('owns nothing by default', () {
    final item = state.itemsByType(BoutiqueItemType.gameAvatar).first;
    expect(state.isOwned(item.id), isFalse);
  });

  test('buying an item marks it owned, idempotently, and notifies once', () {
    final item = state.itemsByType(BoutiqueItemType.nameColor).first;
    var notifications = 0;
    state.addListener(() => notifications++);

    state.buy(item);
    state.buy(item);

    expect(state.isOwned(item.id), isTrue);
    expect(notifications, 1);
  });

  test('buying one item does not affect another', () {
    final items = state.itemsByType(BoutiqueItemType.gameAvatar);
    state.buy(items[0]);

    expect(state.isOwned(items[0].id), isTrue);
    expect(state.isOwned(items[1].id), isFalse);
  });
}
