import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_form_page.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/wallet/wallet_scope.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

// Each modal must match the heavy character form's: same text, same buttons.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;

  late FakeAuthService authService;
  late AuthState auth;

  setUp(() {
    socket = FakeAppSocket()..connected = true;
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
  });

  // A list page that pushes the form, so a Quitter has somewhere to go back to.
  Future<void> openForm(
    WidgetTester tester, {
    String? mapId,
    String? roomId,
    WalletState? wallet,
  }) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final app = MaterialApp(
      locale: const Locale('fr'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => CharacterFormPage(
                mapId: mapId,
                roomId: roomId,
                maxPlayers: 2,
                gameService: CharacterGameService(appSocket: socket),
              ),
            ),
          ),
          child: const Text('liste'),
        ),
      ),
    );
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: wallet == null ? app : WalletScope(state: wallet, child: app),
      ),
    );
    await tester.tap(find.text('liste'));
    await tester.pumpAndSettle();
    expect(find.text('CREER UN PERSONNAGE'), findsOneWidget);
  }

  Future<void> receive(
    WidgetTester tester,
    String event, [
    dynamic data,
  ]) async {
    socket.receive(event, data);
    await tester.pumpAndSettle();
  }

  // Only [available] avatars are free, so Aléatoire picks among them.
  Future<void> fill(
    WidgetTester tester, {
    List<int> available = const [3],
  }) async {
    await receive(tester, 'AvailableAvatarsList', [
      for (var avatar = 1; avatar <= 12; avatar++)
        {
          'avatar': 'assets/avatars/avatar$avatar.webp',
          'isTaken': !available.contains(avatar),
        },
    ]);
    await tester.tap(find.text('Aléatoire'));
    await tester.pumpAndSettle();
  }

  bool saveEnabled(WidgetTester tester) => tester
      .widget<OutlinedButton>(
        find.ancestor(
          of: find.text('Enregistrer'),
          matching: find.byType(OutlinedButton),
        ),
      )
      .enabled;

  testWidgets('only offers the exclusive avatars the account bought', (
    tester,
  ) async {
    final api = FakeWalletApi()..owned.add('game-avatar-nebula');
    final wallet = WalletState(auth: auth, api: api, socket: socket);
    addTearDown(wallet.dispose);
    await tester.runAsync(() async {
      await auth.login(identifier: 'testName', password: 'password');
      await Future<void>.delayed(Duration.zero);
    });

    await openForm(tester, mapId: 'map-1', wallet: wallet);

    Finder avatar(int index) => find.byWidgetPredicate(
      (widget) =>
          widget is Image &&
          widget.image is AssetImage &&
          (widget.image as AssetImage).assetName ==
              'assets/avatars/avatar$index.webp',
    );
    expect(avatar(1), findsWidgets);
    expect(avatar(12), findsWidgets);
    expect(avatar(13), findsWidgets);
    expect(avatar(14), findsNothing);
    expect(avatar(15), findsNothing);
    expect(avatar(16), findsNothing);
  });

  testWidgets('a locked game offers Réessayer and Quitter', (tester) async {
    await openForm(tester, roomId: 'room1');

    await receive(tester, 'gameInaccessible', 'La partie est verrouillée.');

    expect(find.text('La partie est verrouillée.'), findsOneWidget);
    expect(find.text('Réessayer'), findsOneWidget);
    expect(find.text('Quitter'), findsOneWidget);

    // Réessayer only closes it; the form stays, still locked.
    await tester.tap(find.text('Réessayer'));
    await tester.pumpAndSettle();
    expect(find.text('La partie est verrouillée.'), findsNothing);
    expect(find.text('CREER UN PERSONNAGE'), findsOneWidget);

    await fill(tester);
    await tester.tap(find.text('Enregistrer'));
    await tester.pumpAndSettle();
    expect(find.text('La partie est verrouillée.'), findsOneWidget);

    await tester.tap(find.text('Quitter'));
    await tester.pumpAndSettle();
    expect(find.text('liste'), findsOneWidget);
  });

  testWidgets('an unlocked game can be submitted again', (tester) async {
    await openForm(tester, roomId: 'room1');
    await receive(tester, 'gameInaccessible', 'La partie est verrouillée.');
    await tester.tap(find.text('Réessayer'));
    await tester.pumpAndSettle();

    await receive(tester, 'gameAccessible');
    await fill(tester);
    await tester.tap(find.text('Enregistrer'));
    await tester.pumpAndSettle();

    expect(find.text('La partie est verrouillée.'), findsNothing);
    expect(socket.sent.last.event, 'joinGame');

    // A server refusal is still a modal, as on the heavy client.
    await receive(tester, 'error', {'message': 'Partie introuvable.'});
    expect(find.text('Erreur du serveur.'), findsOneWidget);
    expect(find.text('OK'), findsOneWidget);
  });

  testWidgets('the organizer leaving only offers Quitter', (tester) async {
    await openForm(tester, roomId: 'room1');

    await receive(
      tester,
      'organizerLeft',
      'L’organisateur a quitté la salle. Partie annulée.',
    );

    expect(find.text('L’organisateur a quitté la salle.'), findsOneWidget);
    expect(find.text('Réessayer'), findsNothing);

    // Neither Back nor the overlay closes it.
    await tester.binding.handlePopRoute();
    await tester.tapAt(const Offset(20, 1500));
    await tester.pumpAndSettle();
    expect(find.text('Quitter'), findsOneWidget);

    await tester.tap(find.text('Quitter'));
    await tester.pumpAndSettle();
    expect(find.text('liste'), findsOneWidget);
  });

  testWidgets('the organizer leaving replaces an open lock modal', (
    tester,
  ) async {
    await openForm(tester, roomId: 'room1');
    await receive(tester, 'gameInaccessible', 'La partie est verrouillée.');

    await receive(
      tester,
      'organizerLeft',
      'L’organisateur a quitté la salle. Partie annulée.',
    );

    expect(find.text('La partie est verrouillée.'), findsNothing);
    expect(find.text('Réessayer'), findsNothing);
    expect(find.text('Quitter'), findsOneWidget);
  });

  testWidgets('Enregistrer stays disabled and says what is missing', (
    tester,
  ) async {
    await auth.login(identifier: 'testName', password: 'password');
    await openForm(tester, mapId: 'map1');

    expect(saveEnabled(tester), isFalse);
    // No name to fill in: the account username is shown instead (3.5.1.9).
    // The only field is the organizer's entry price.
    expect(find.byType(TextField), findsOneWidget);
    expect(find.byKey(const ValueKey('entry-fee-field')), findsOneWidget);
    expect(
      find.text('Vous jouez en tant que testName', findRichText: true),
      findsOneWidget,
    );
    expect(find.text('Veuillez choisir les attributs'), findsOneWidget);

    await tester.tap(find.text('Aléatoire'));
    await tester.pumpAndSettle();
    expect(saveEnabled(tester), isTrue);
    expect(find.text('Veuillez choisir les attributs'), findsNothing);
    expect(find.text('OK'), findsNothing);
  });

  testWidgets('the entry price cannot go above the organizer balance', (
    tester,
  ) async {
    await auth.login(identifier: 'testName', password: 'password');
    final api = FakeWalletApi()..balance = 50;
    final wallet = WalletState(auth: auth, api: api, socket: socket);
    addTearDown(wallet.dispose);
    await openForm(tester, mapId: 'map1', wallet: wallet);
    await tester.tap(find.text('Aléatoire'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const ValueKey('entry-fee-field')), '80');
    await tester.pump();
    expect(
      find.text("Le prix d'entrée ne peut pas dépasser votre solde"),
      findsOneWidget,
    );
    expect(saveEnabled(tester), isFalse);

    await tester.enterText(find.byKey(const ValueKey('entry-fee-field')), '-3');
    await tester.pump();
    expect(
      find.text("Le prix d'entrée doit être un nombre entier positif ou nul"),
      findsOneWidget,
    );

    await tester.enterText(find.byKey(const ValueKey('entry-fee-field')), '50');
    await tester.pump();
    expect(saveEnabled(tester), isTrue);
  });

  testWidgets('a joining player is not asked for a price', (tester) async {
    await openForm(tester, roomId: 'room1');
    expect(find.byKey(const ValueKey('entry-fee-field')), findsNothing);
  });

  testWidgets('an avatar taken in the meantime disables Enregistrer', (
    tester,
  ) async {
    await openForm(tester, roomId: 'room1');
    await fill(tester, available: [3]);
    expect(saveEnabled(tester), isTrue);

    await receive(tester, 'AvailableAvatarsUpdated', [
      for (var avatar = 1; avatar <= 12; avatar++)
        {'avatar': 'assets/avatars/avatar$avatar.webp', 'isTaken': true},
    ]);

    expect(find.text('Cet avatar est déjà choisi'), findsOneWidget);
    expect(saveEnabled(tester), isFalse);
  });

  testWidgets('the chosen map being deleted sends back to the list', (
    tester,
  ) async {
    await openForm(tester, mapId: 'map1');

    await receive(tester, 'mapDeleted', 'other-map');
    expect(find.text('OK'), findsNothing);

    await receive(tester, 'mapDeleted', 'map1');
    expect(
      find.text('La carte que vous aviez choisie a été supprimée.'),
      findsOneWidget,
    );

    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    expect(find.text('liste'), findsOneWidget);
  });
}
