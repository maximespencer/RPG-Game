import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/wallet/wallet_api.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeWalletApi api;
  late FakeAppSocket socket;
  late WalletState state;

  setUp(() {
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    api = FakeWalletApi()..balance = 100;
    socket = FakeAppSocket();
    state = WalletState(auth: auth, api: api, socket: socket);
  });

  tearDown(() async {
    state.dispose();
    auth.dispose();
    await authService.events.close();
  });

  Future<void> login() async {
    await auth.login(identifier: 'testName', password: 'password');
    await Future<void>.delayed(Duration.zero);
  }

  test('loads the wallet on login and forgets it on logout', () async {
    expect(state.balance, isNull);

    await login();

    expect(api.walletCalls, 1);
    expect(state.balance, 100);
    expect(socket.handlers[SocketEvents.walletUpdated], isNotEmpty);

    await auth.logout();

    expect(state.balance, isNull);
    expect(socket.handlers[SocketEvents.walletUpdated], isEmpty);
  });

  test('takes the balance and the reward the server pushes', () async {
    await login();
    var notifications = 0;
    state.addListener(() => notifications++);

    socket.receive(SocketEvents.walletUpdated, {
      'balance': 150,
      'reward': {'roomId': 'room-1', 'amount': 50, 'isWinner': true},
    });

    expect(state.balance, 150);
    expect(notifications, 1);
    expect(state.rewardFor('room-1')?.amount, 50);
    expect(state.rewardFor('room-1')?.isWinner, isTrue);
    expect(state.rewardFor('room-2'), isNull);
  });

  test('reloads the wallet after a reconnect', () async {
    socket.connected = true;
    await login();

    socket.receive('connect');
    await Future<void>.delayed(Duration.zero);

    expect(api.walletCalls, 2);
  });

  test('applies a purchase and reports a refusal', () async {
    await login();

    expect(await state.purchase('name-color-gold'), isNull);
    expect(state.isOwned('name-color-gold'), isTrue);

    api.purchaseError = WalletErrorCode.insufficientFunds;
    expect(
      await state.purchase('game-avatar-phantom'),
      WalletErrorCode.insufficientFunds,
    );
    expect(state.isOwned('game-avatar-phantom'), isFalse);
  });

  test('withholds the exclusive avatars that were not bought', () async {
    api.owned.add('game-avatar-nebula');
    await login();

    expect(state.canUseAvatar(1), isTrue);
    expect(state.canUseAvatar(13), isTrue);
    expect(state.canUseAvatar(14), isFalse);
    expect(state.canUseAvatar(12), isTrue);
  });
}
