import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../shared/network/auth_headers.dart';
import '../../shared/network/authenticated_api_client.dart';

/// Why the server refused a purchase (`common/enums/wallet-error-code.enum`).
enum WalletErrorCode {
  insufficientFunds,
  itemAlreadyOwned,
  unknownItem,
  failed,
}

class WalletApiException implements Exception {
  const WalletApiException(this.code);

  final WalletErrorCode code;
}

class WalletSnapshot {
  const WalletSnapshot({required this.balance, required this.ownedItemIds});

  final int balance;
  final Set<String> ownedItemIds;

  factory WalletSnapshot.fromJson(Map<String, dynamic> json) {
    final balance = json['balance'];
    final owned = json['ownedItemIds'];
    if (balance is! num || owned is! List) {
      throw const FormatException('Invalid wallet response');
    }
    return WalletSnapshot(
      balance: balance.toInt(),
      ownedItemIds: Set.unmodifiable(owned.whereType<String>()),
    );
  }
}

/// What one game paid this account.
class GameReward {
  const GameReward({
    required this.roomId,
    required this.amount,
    required this.isWinner,
    this.entryFeeShare = 0,
  });

  final String roomId;
  final int amount;
  final bool isWinner;

  /// The part of [amount] taken from the game's entry fees.
  final int entryFeeShare;

  static GameReward? tryParse(dynamic json) {
    if (json is! Map) return null;
    final roomId = json['roomId'];
    final amount = json['amount'];
    final isWinner = json['isWinner'];
    if (roomId is! String || amount is! num || isWinner is! bool) return null;
    return GameReward(
      roomId: roomId,
      amount: amount.toInt(),
      isWinner: isWinner,
      entryFeeShare: (json['entryFeeShare'] as num?)?.toInt() ?? 0,
    );
  }
}

abstract interface class WalletRepository {
  Future<WalletSnapshot> getWallet();
  Future<WalletSnapshot> purchase(String itemId);
}

class WalletApi implements WalletRepository {
  WalletApi({AuthenticatedApiClient? client, AccessTokenProvider? accessToken})
    : _client = client ?? AuthenticatedApiClient(accessToken: accessToken),
      _ownsClient = client == null;

  final AuthenticatedApiClient _client;
  final bool _ownsClient;

  @override
  Future<WalletSnapshot> getWallet() async {
    final response = await _request(() => _client.get('/api/wallet'));
    _expect(response, 200);
    return _snapshot(response);
  }

  @override
  Future<WalletSnapshot> purchase(String itemId) async {
    final response = await _request(
      () => _client.post(
        '/api/wallet/purchases',
        body: jsonEncode({'itemId': itemId}),
      ),
    );
    _expect(response, 201);
    return _snapshot(response);
  }

  Future<http.Response> _request(
    Future<http.Response> Function() operation,
  ) async {
    try {
      return await operation();
    } catch (_) {
      throw const WalletApiException(WalletErrorCode.failed);
    }
  }

  void _expect(http.Response response, int expectedStatus) {
    if (response.statusCode == expectedStatus) return;
    throw WalletApiException(switch (_errorCode(response)) {
      'INSUFFICIENT_FUNDS' => WalletErrorCode.insufficientFunds,
      'ITEM_ALREADY_OWNED' => WalletErrorCode.itemAlreadyOwned,
      'UNKNOWN_ITEM' => WalletErrorCode.unknownItem,
      _ => WalletErrorCode.failed,
    });
  }

  WalletSnapshot _snapshot(http.Response response) {
    try {
      return WalletSnapshot.fromJson(
        (jsonDecode(response.body) as Map).cast<String, dynamic>(),
      );
    } catch (_) {
      throw const WalletApiException(WalletErrorCode.failed);
    }
  }

  String? _errorCode(http.Response response) {
    try {
      return (jsonDecode(response.body) as Map)['code'] as String?;
    } catch (_) {
      return null;
    }
  }

  void dispose() {
    if (_ownsClient) _client.dispose();
  }
}
