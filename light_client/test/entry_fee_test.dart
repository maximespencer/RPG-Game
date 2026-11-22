import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/join/data/available_games_service.dart';
import 'package:flutter_application_1/features/join/join_game_page.dart';
import 'package:flutter_application_1/features/wallet/wallet_api.dart';
import 'package:flutter_application_1/features/wallet/wallet_balance.dart';
import 'package:flutter_application_1/features/wallet/wallet_scope.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations_fr.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

// Games with an entry price: shown on the card, confirmed before paying.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;
  late FakeAuthService authService;
  late AuthState auth;
  late FakeWalletApi api;
  late WalletState wallet;

  setUp(() async {
    socket = FakeAppSocket()..connected = true;
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    api = FakeWalletApi()..balance = 100;
    wallet = WalletState(auth: auth, api: api, socket: socket);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
    addTearDown(wallet.dispose);
    await auth.login(identifier: 'testName', password: 'password');
  });

  Map<String, dynamic> payingGame({int entryFee = 30}) => {
    'roomId': 'paying',
    'mapId': 'map1',
    'boardSize': 10,
    'maxPlayers': 4,
    'gameMode': 'Classique',
    'players': const [],
    'entryFee': entryFee,
  };

  // The join flow first asks the server whether the room may be entered
  // (blocked users, friends only) before showing the price.
  Future<void> answerEntryCheck(WidgetTester tester) async {
    await tester.pump();
    socket.receive('gameEntryChecked', {'roomId': 'paying'});
    await tester.pumpAndSettle();
  }

  Future<void> openList(WidgetTester tester) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final gameService = CharacterGameService(appSocket: socket);
    addTearDown(gameService.dispose);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: WalletScope(
          state: wallet,
          child: MaterialApp(
            locale: const Locale('fr'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: JoinGamePage(
              gamesService: AvailableGamesService(appSocket: socket),
              gameService: gameService,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('shows the price and stays on the list when cancelled', (
    tester,
  ) async {
    await openList(tester);
    socket.receive('UnlockedGamesList', [payingGame()]);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('entry-fee-badge')), findsOneWidget);
    expect(find.text('Entrée : 30 pièces'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('entry-fee-badge')));
    await answerEntryCheck(tester);
    expect(find.textContaining('coûte 30 pièces'), findsOneWidget);

    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();
    expect(find.byType(JoinGamePage), findsOneWidget);
    expect(find.text('CREER UN PERSONNAGE'), findsNothing);
  });

  testWidgets('refuses a game the player cannot afford', (tester) async {
    await openList(tester);
    socket.receive('UnlockedGamesList', [payingGame(entryFee: 500)]);
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('entry-fee-badge')));
    await answerEntryCheck(tester);

    expect(
      find.text(
        "Solde insuffisant pour payer le prix d'entrée de cette partie.",
      ),
      findsOneWidget,
    );
    expect(find.textContaining('coûte'), findsNothing);
  });

  test('the reward message tells the share of the entry fees', () {
    final l10n = AppLocalizationsFr();
    expect(
      rewardMessage(
        l10n,
        const GameReward(
          roomId: 'r',
          amount: 90,
          isWinner: true,
          entryFeeShare: 40,
        ),
      ),
      "Victoire ! Vous gagnez 90 pièces. Dont 40 pièces des prix d'entrée.",
    );
    expect(
      rewardMessage(
        l10n,
        const GameReward(roomId: 'r', amount: 50, isWinner: true),
      ),
      'Victoire ! Vous gagnez 50 pièces.',
    );
  });

  test('a game reward reads its share of the entry fees', () {
    final reward = GameReward.tryParse({
      'roomId': 'r',
      'amount': 60,
      'isWinner': false,
      'entryFeeShare': 50,
    });
    expect(reward?.entryFeeShare, 50);
  });
}
