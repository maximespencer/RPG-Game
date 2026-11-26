import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/boutique/boutique_page.dart';
import 'package:flutter_application_1/features/boutique/boutique_state.dart';
import 'package:flutter_application_1/features/wallet/wallet_api.dart';
import 'package:flutter_application_1/features/wallet/wallet_scope.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeWalletApi api;
  late WalletState wallet;
  late BoutiqueState state;

  setUp(() {
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    api = FakeWalletApi();
    wallet = WalletState(auth: auth, api: api, socket: FakeAppSocket());
    state = BoutiqueState(wallet: wallet);
  });

  tearDown(() async {
    state.dispose();
    wallet.dispose();
    auth.dispose();
    await authService.events.close();
  });

  Finder key(String value) => find.byKey(ValueKey(value));

  Future<void> pumpPage(WidgetTester tester) async {
    await tester.runAsync(() async {
      await auth.login(identifier: 'testName', password: 'password');
      await Future<void>.delayed(Duration.zero);
    });
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: WalletScope(
          state: wallet,
          child: MaterialApp(
            theme: AppTheme.dark(),
            locale: const Locale('en'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: BoutiquePage(boutiqueState: state),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('defaults to the game-avatar section with its 4 items', (
    tester,
  ) async {
    await pumpPage(tester);

    expect(key('boutique-price-game-avatar-nebula'), findsOneWidget);
    expect(key('boutique-price-profile-avatar-golden'), findsNothing);
    expect(
      find.byKey(const ValueKey('boutique-tab-gameAvatar')),
      findsOneWidget,
    );
  });

  testWidgets('switches sections on tab tap', (tester) async {
    await pumpPage(tester);

    await tester.tap(find.byKey(const ValueKey('boutique-tab-profileAvatar')));
    await tester.pump();

    expect(key('boutique-price-profile-avatar-golden'), findsOneWidget);
    expect(key('boutique-price-game-avatar-nebula'), findsNothing);
  });

  testWidgets(
    'tapping the price opens a confirmation instead of buying immediately',
    (tester) async {
      await pumpPage(tester);

      await tester.tap(key('boutique-price-game-avatar-nebula'));
      await tester.pumpAndSettle();

      expect(find.text('Buy Nebula Warrior for 150 coins?'), findsOneWidget);
      expect(state.isOwned('game-avatar-nebula'), isFalse);
    },
  );

  testWidgets('confirming the purchase buys the item and shows Bought', (
    tester,
  ) async {
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(state.isOwned('game-avatar-nebula'), isTrue);
    expect(key('boutique-bought-game-avatar-nebula'), findsOneWidget);
    expect(key('boutique-price-game-avatar-nebula'), findsNothing);
  });

  testWidgets('shows the balance', (tester) async {
    await pumpPage(tester);

    expect(
      tester.widget<Text>(key('wallet-balance-amount')).data,
      '${api.balance}',
    );
  });

  testWidgets('refuses an item the balance cannot cover, without buying', (
    tester,
  ) async {
    api.balance = 10;
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();

    expect(find.textContaining('Insufficient balance'), findsOneWidget);
    expect(api.purchases, isEmpty);
  });

  testWidgets('shows why the server refused a purchase', (tester) async {
    api.purchaseError = WalletErrorCode.itemAlreadyOwned;
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(find.text('You already own this item.'), findsOneWidget);
  });

  testWidgets('cancelling the purchase leaves the item unowned', (
    tester,
  ) async {
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();

    expect(state.isOwned('game-avatar-nebula'), isFalse);
    expect(key('boutique-price-game-avatar-nebula'), findsOneWidget);
  });
}
