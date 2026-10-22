import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../auth/auth_state.dart';
import '../boutique/boutique_catalog.dart';
import 'wallet_api.dart';

/// The signed-in account's coins and boutique items, as the server keeps them:
/// read on login and after a reconnect, then kept current by the server's
/// walletUpdated pushes (game rewards, purchases).
class WalletState extends ChangeNotifier {
  WalletState({
    required AuthState auth,
    WalletRepository? api,
    AppSocket? socket,
  }) : _auth = auth,
       _api = api ?? WalletApi(accessToken: () => auth.accessToken),
       _ownsApi = api == null,
       _socket = socket ?? AppSocket.instance {
    _auth.addListener(_syncAccount);
    _syncAccount();
  }

  static final Map<int, String> _exclusiveItemByAvatar = {
    for (final entry in exclusiveGameAvatars.entries) entry.value: entry.key,
  };
  static final Map<String, String> _exclusiveItemByProfileAvatar = {
    for (final entry in exclusiveProfileAvatars.entries) entry.value: entry.key,
  };

  final AuthState _auth;
  final WalletRepository _api;
  final bool _ownsApi;
  final AppSocket _socket;

  int? balance;
  Set<String> ownedItemIds = const {};

  /// What the last game paid this account, for its end-of-game screens.
  GameReward? lastReward;

  final Map<String, void Function(dynamic)> _socketHandlers = {};
  String? _activeUserId;
  int _generation = 0;
  bool _hasConnected = false;
  bool _disposed = false;

  bool isOwned(String itemId) => ownedItemIds.contains(itemId);

  /// Any avatar not sold in the boutique is free for everyone.
  bool canUseAvatar(int avatar) {
    final itemId = _exclusiveItemByAvatar[avatar];
    return itemId == null || isOwned(itemId);
  }

  /// Same as [canUseAvatar], for a profile avatar's asset path.
  bool canUseProfileAvatar(String path) {
    final itemId = _exclusiveItemByProfileAvatar[path];
    return itemId == null || isOwned(itemId);
  }

  GameReward? rewardFor(String? roomId) =>
      lastReward != null && lastReward!.roomId == roomId ? lastReward : null;

  Future<void> refresh() async {
    if (_activeUserId == null) return;
    final generation = _generation;
    try {
      final wallet = await _api.getWallet();
      if (generation == _generation) _apply(wallet);
    } catch (_) {
      // Keeps what is shown; the next push or reconnect brings it up to date.
    }
  }

  /// Null once bought, otherwise why the server refused it.
  Future<WalletErrorCode?> purchase(String itemId) async {
    final generation = _generation;
    try {
      final wallet = await _api.purchase(itemId);
      if (generation == _generation) _apply(wallet);
      return null;
    } on WalletApiException catch (error) {
      return error.code;
    } catch (_) {
      return WalletErrorCode.failed;
    }
  }

  void _apply(WalletSnapshot wallet) {
    balance = wallet.balance;
    ownedItemIds = wallet.ownedItemIds;
    _notify();
  }

  void _syncAccount() {
    final userId = _auth.user?.id;
    if (userId == _activeUserId) return;
    _stop();
    if (userId != null) _start(userId);
  }

  void _start(String userId) {
    _activeUserId = userId;
    final generation = _generation;
    _hasConnected = _socket.connected;
    _listen(SocketEvents.walletUpdated, (data) {
      if (generation != _generation || data is! Map) return;
      final newBalance = data['balance'];
      if (newBalance is num) balance = newBalance.toInt();
      lastReward = GameReward.tryParse(data['reward']) ?? lastReward;
      _notify();
    });
    _listen('connect', (_) {
      if (generation != _generation) return;
      if (_hasConnected) unawaited(refresh());
      _hasConnected = true;
    });
    unawaited(refresh());
  }

  void _listen(String event, void Function(dynamic) handler) {
    _socketHandlers[event] = handler;
    _socket.on(event, handler);
  }

  void _stop() {
    _generation++;
    for (final entry in _socketHandlers.entries) {
      _socket.off(entry.key, entry.value);
    }
    _socketHandlers.clear();
    _activeUserId = null;
    balance = null;
    ownedItemIds = const {};
    lastReward = null;
    _notify();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _auth.removeListener(_syncAccount);
    _stop();
    if (_ownsApi) {
      final api = _api;
      if (api is WalletApi) api.dispose();
    }
    super.dispose();
  }
}
