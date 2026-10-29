import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/boutique/boutique_item.dart';
import 'package:flutter_application_1/features/boutique/boutique_state.dart';
import 'package:flutter_application_1/features/wallet/wallet_api.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

const _itemsPerType = 4;

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeWalletApi api;
  late WalletState wallet;
  late BoutiqueState state;

  setUp(() async {
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    api = FakeWalletApi()..balance = 100;
    wallet = WalletState(auth: auth, api: api, socket: FakeAppSocket());
    state = BoutiqueState(wallet: wallet, auth: auth);
    await auth.login(identifier: 'testName', password: 'password');
    await Future<void>.delayed(Duration.zero);
  });

  tearDown(() async {
    state.dispose();
    wallet.dispose();
    auth.dispose();
    await authService.events.close();
  });

  test('seeds the catalog with 4 items per type', () {
    expect(
      state.itemsByType(BoutiqueItemType.gameAvatar).length,
      _itemsPerType,
    );
    expect(
      state.itemsByType(BoutiqueItemType.profileAvatar).length,
      _itemsPerType,
    );
    expect(state.itemsByType(BoutiqueItemType.nameColor).length, _itemsPerType);
  });

  test('owns nothing by default', () {
    final item = state.itemsByType(BoutiqueItemType.gameAvatar).first;
    expect(state.isOwned(item.id), isFalse);
  });

  test('can only afford what the balance covers', () {
    final cheap = state.itemsByType(BoutiqueItemType.nameColor).first;
    final dear = state.itemsByType(BoutiqueItemType.gameAvatar).last;

    expect(state.canAfford(cheap), isTrue);
    expect(state.canAfford(dear), isFalse);
  });

  test('buying through the wallet marks the item owned', () async {
    final item = state.itemsByType(BoutiqueItemType.nameColor).first;

    expect(await state.buy(item), isNull);

    expect(api.purchases, [item.id]);
    expect(state.isOwned(item.id), isTrue);
    expect(state.isPurchasing, isFalse);
  });

  test('a refused purchase leaves the item unowned', () async {
    api.purchaseError = WalletErrorCode.insufficientFunds;
    final item = state.itemsByType(BoutiqueItemType.nameColor).first;

    expect(await state.buy(item), WalletErrorCode.insufficientFunds);
    expect(state.isOwned(item.id), isFalse);
  });

  test('equips a bought color on the profile, and takes it off', () async {
    api.owned.add('name-color-gold');
    await wallet.refresh();
    final gold = state.catalog.firstWhere(
      (item) => item.id == 'name-color-gold',
    );

    expect(state.canEquip(gold), isTrue);
    expect(await state.equip(gold), isTrue);
    expect(authService.lastNameColor, 'name-color-gold');
    expect(auth.user?.nameColor, 'name-color-gold');
    expect(state.isEquipped(gold), isTrue);

    expect(await state.unequipNameColor(), isTrue);
    expect(auth.user?.nameColor, isNull);
  });

  test('equips a bought profile avatar in place of the current one', () async {
    api.owned.add('profile-avatar-golden');
    await wallet.refresh();
    final golden = state.catalog.firstWhere(
      (item) => item.id == 'profile-avatar-golden',
    );

    expect(await state.equip(golden), isTrue);
    expect(auth.user?.avatar, 'assets/profile-avatars/profile13.webp');
    expect(state.isEquipped(golden), isTrue);
  });

  test('equips neither what is not owned nor a game avatar', () async {
    api.owned.add('game-avatar-nebula');
    await wallet.refresh();

    for (final id in ['name-color-pink', 'game-avatar-nebula']) {
      final item = state.catalog.firstWhere((candidate) => candidate.id == id);
      expect(state.canEquip(item), isFalse);
      expect(await state.equip(item), isFalse);
    }
    expect(authService.updateNameColorCalls, 0);
  });

  test('a refused color is not kept', () async {
    api.owned.add('name-color-gold');
    await wallet.refresh();
    authService.onUpdateNameColor = (_) async => throw Exception('refused');
    final gold = state.catalog.firstWhere(
      (item) => item.id == 'name-color-gold',
    );

    expect(await state.equip(gold), isFalse);
    expect(auth.user?.nameColor, isNull);
  });
}
