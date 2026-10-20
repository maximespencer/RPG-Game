import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_form_page.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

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
  }) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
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
        ),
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
    expect(find.text('Partie introuvable.'), findsOneWidget);
    expect(find.text('OK'), findsOneWidget);
  });

  testWidgets('the organizer leaving only offers Quitter', (tester) async {
    await openForm(tester, roomId: 'room1');

    await receive(
      tester,
      'organizerLeft',
      'L’organisateur a quitté la salle. Partie annulée.',
    );

    expect(
      find.text('L’organisateur a quitté la salle. Partie annulée.'),
      findsOneWidget,
    );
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
    expect(find.byType(TextField), findsNothing);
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
