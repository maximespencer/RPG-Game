import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/join/data/available_game.dart';
import 'package:flutter_application_1/features/join/data/available_games_service.dart';
import 'package:flutter_application_1/features/join/join_game_page.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_page.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

// Same option as the heavy wait page: the organizer picks it before the start.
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

  Future<void> openRoom(WidgetTester tester, {required bool organizer}) async {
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
          home: WaitingRoomPage(
            session: GameSession(
              roomId: 'room1',
              maxPlayers: 4,
              playerId: 'p1',
              playerName: 'Bob',
              isOrganizer: organizer,
            ),
            service: WaitingRoomService(appSocket: socket),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  group('waiting room', () {
    testWidgets(
      'the organizer sends the choice and the box follows the server',
      (tester) async {
        await openRoom(tester, organizer: true);
        final toggle = find.byKey(const ValueKey('drop-in-toggle'));
        expect(tester.widget<Checkbox>(toggle).value, isFalse);

        await tester.tap(toggle);
        await tester.pump();

        expect(socket.sent.last.event, 'setDropInDropOut');
        expect(socket.sent.last.data, {'roomId': 'room1', 'enabled': true});
        expect(tester.widget<Checkbox>(toggle).value, isFalse);

        socket.receive('dropInDropOutUpdated', true);
        await tester.pumpAndSettle();

        expect(tester.widget<Checkbox>(toggle).value, isTrue);
      },
    );

    testWidgets('other players only see the state', (tester) async {
      await openRoom(tester, organizer: false);

      expect(find.byKey(const ValueKey('drop-in-toggle')), findsNothing);
      expect(find.text('Drop-in / Drop-out : désactivé'), findsOneWidget);

      socket.receive('dropInDropOutUpdated', true);
      await tester.pumpAndSettle();

      expect(find.text('Drop-in / Drop-out : activé'), findsOneWidget);
    });
  });

  group('join list', () {
    Map<String, dynamic> game(String roomId, {bool started = false}) => {
      'roomId': roomId,
      'boardSize': 10,
      'maxPlayers': 4,
      'gameMode': 'Classique',
      'players': const [],
      'hasStarted': started,
      'isDropInDropOut': true,
    };

    test('reads the drop-in fields', () {
      final parsed = AvailableGame.fromJson(game('r', started: true));
      expect(parsed.hasStarted, isTrue);
      expect(parsed.isDropInDropOut, isTrue);
      expect(
        AvailableGame.fromJson({...game('r'), 'hasStarted': null}).hasStarted,
        isFalse,
      );
    });

    test(
      'lists games in progress too, with only the players still in them',
      () async {
        final service = AvailableGamesService(appSocket: socket);
        final received = <List<AvailableGame>>[];
        final subscription = service.games.listen(received.add);
        await service.connect();

        socket.receive('UnlockedGamesList', [
          game('waiting'),
          {
            ...game('running', started: true),
            'players': [
              {'isActive': true},
              {'isActive': false},
            ],
          },
        ]);
        await Future<void>.delayed(Duration.zero);

        expect(received.single.map((game) => game.roomId), [
          'waiting',
          'running',
        ]);
        expect(received.single.last.playerCount, 1);
        await subscription.cancel();
        await service.dispose();
      },
    );

    testWidgets(
      'asks for a seat without a character when joining a game in progress',
      (tester) async {
        tester.view.physicalSize = const Size(2560, 1600);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        final gameService = CharacterGameService(appSocket: socket);
        addTearDown(gameService.dispose);
        await tester.pumpWidget(
          AuthScope(
            state: auth,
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
        );
        await tester.pump();
        socket.receive('UnlockedGamesList', [game('running', started: true)]);
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const ValueKey('drop-in-badge')));
        await tester.pump();
        // The server is first asked whether the room may be entered.
        expect(socket.sent.last.event, 'checkGameEntry');
        socket.receive('gameEntryChecked', {'roomId': 'running'});
        await tester.pump();

        expect(socket.sent.last.event, 'dropIn');
        expect(socket.sent.last.data, {'roomId': 'running', 'player': null});

        // Full in the meantime: told so, and still on the list.
        socket.receive('gameInaccessible', 'La partie est verrouillée.');
        await tester.pumpAndSettle();
        expect(find.text('La partie est verrouillée.'), findsOneWidget);
        expect(find.byType(JoinGamePage), findsOneWidget);
      },
    );
  });
}
