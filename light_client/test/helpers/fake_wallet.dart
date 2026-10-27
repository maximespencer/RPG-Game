import 'package:flutter_application_1/features/wallet/wallet_api.dart';

class FakeWalletApi implements WalletRepository {
  int balance = 1000;
  final Set<String> owned = {};
  WalletErrorCode? purchaseError;
  int walletCalls = 0;
  final purchases = <String>[];

  WalletSnapshot get _snapshot =>
      WalletSnapshot(balance: balance, ownedItemIds: Set.of(owned));

  @override
  Future<WalletSnapshot> getWallet() async {
    walletCalls++;
    return _snapshot;
  }

  @override
  Future<WalletSnapshot> purchase(String itemId) async {
    purchases.add(itemId);
    final error = purchaseError;
    if (error != null) throw WalletApiException(error);
    owned.add(itemId);
    return _snapshot;
  }
}
