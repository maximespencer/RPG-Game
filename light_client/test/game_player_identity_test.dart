import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/game/data/game_models.dart';
import 'package:flutter_application_1/features/game/game_page.dart';
import 'package:flutter_application_1/features/game/game_session_controller.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';

// Issue 118: in a match, only we see a marker above our own character, and
// the player list shows the account avatar with a character badge, as on the
// heavy client.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  Map<String, dynamic> player(String id, {String? accountAvatar}) => {
    'character': {
      'characterName': 'Hero $id',
      'avatarSelected': {
        'avatar': 'assets/images/avatar1.webp',
        'isTaken': true,
      },
      'bonusPlus2': 'speed',
      'diceBonus': 'attack',
    },
    'isOrganizer': id == 'p1',
    'isActive': true,
    'socketId': 'socket-$id',
    'playerId': id,
    'nWins': 0,
    'nLifePoints': 4,
    'accountAvatar': ?accountAvatar,
  };

  Map<String, dynamic> game() {
    final me = player(
      'p1',
      accountAvatar: 'assets/profile-avatars/profile1.webp',
    );
    final bot = {...player('bot'), 'isVirtual': true};
    return {
      'roomId': 'room1',
      'mapId': 'map1',
      'maxPlayers': 2,
      'isLocked': true,
      'board': {
        'tiles': [
          {
            'type': 'Moon',
            'position': {'x': 0, 'y': 0},
            'items': <dynamic>[],
            'player': {
              ...me,
              'position': {'x': 0, 'y': 0},
            },
          },
          {
            'type': 'Moon',
            'position': {'x': 1, 'y': 0},
            'items': <dynamic>[],
            'player': {
              ...bot,
              'position': {'x': 1, 'y': 0},
            },
          },
          {
            'type': 'Moon',
            'position': {'x': 0, 'y': 1},
            'items': <dynamic>[],
          },
          {
            'type': 'Moon',
            'position': {'x': 1, 'y': 1},
            'items': <dynamic>[],
          },
        ],
      },
      'boardSize': 2,
      'isDebug': false,
      'gameMode': 'Classique',
      'players': [me, bot],
      'currPlayer': me,
    };
  }

  test('reads the account avatar of a game player', () {
    final parsed = GamePlayer.fromJson(
      player('p1', accountAvatar: 'https://x/y.png'),
    );
    expect(parsed.accountAvatar, 'https://x/y.png');
    expect(GamePlayer.fromJson(player('bot')).accountAvatar, isNull);
  });

  Future<void> openGame(
    WidgetTester tester, {
    required String me,
    bool fullRoom = false,
  }) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final socket = FakeAppSocket()..connected = true;
    final data = game();
    if (fullRoom) {
      (data['players'] as List).addAll(<Map<String, dynamic>>[
        for (var index = 0; index < 4; index++) player('bot-$index'),
      ]);
      data['maxPlayers'] = 6;
    }
    final snapshot = GameStateSnapshot.fromJson(data);
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('fr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: GamePage(
          game: snapshot,
          playerId: me,
          controller: GameSessionController(
            initialGame: snapshot,
            playerId: me,
            socket: socket,
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('tapping an actionable opponent in debug mode sends an attack', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final socket = FakeAppSocket()..connected = true;
    final snapshot = GameStateSnapshot.fromJson({...game(), 'isDebug': true});
    final controller = GameSessionController(
      initialGame: snapshot,
      playerId: 'p1',
      socket: socket,
    );
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('fr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: GamePage(game: snapshot, playerId: 'p1', controller: controller),
      ),
    );
    socket.receive('startTurn');
    await tester.pump();
    expect(find.byKey(const ValueKey('game-debug-badge')), findsOneWidget);
    expect(find.text('DÉBOGAGE'), findsOneWidget);
    expect(find.text("C'est ton tour !"), findsOneWidget);
    await tester.tap(
      find.widgetWithText(OutlinedButton, 'Effectuer une action'),
    );
    expect(socket.sent.last.event, 'getInteractionState');
    socket.receive('interactionState', {
      'actionablePositions': [
        {'x': 1, 'y': 0},
      ],
    });
    await tester.pump();
    final board = tester.getRect(find.byType(GridView));
    await tester.tapAt(
      Offset(board.left + board.width * 0.75, board.top + board.width * 0.25),
    );
    expect(socket.sent.last.event, 'interactionIntent');
    expect(socket.sent.last.data['targetPosition'], {'x': 1, 'y': 0});
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('marks only our own character on the board', (tester) async {
    await openGame(tester, me: 'p1');
    expect(find.byKey(const ValueKey('my-player-marker')), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await openGame(tester, me: 'p2');
    expect(find.byKey(const ValueKey('my-player-marker')), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'opening and closing the chat keyboard keeps the board full size',
    (tester) async {
      await openGame(tester, me: 'p1', fullRoom: true);
      tester.view.physicalSize = const Size(1280, 800);
      await tester.pump();
      final boardBefore = tester.getRect(find.byType(GridView));
      expect(tester.takeException(), isNull);

      for (final keyboardHeight in [150.0, 300.0, 400.0, 0.0]) {
        tester.view.viewInsets = FakeViewPadding(bottom: keyboardHeight);
        await tester.pump();
        expect(tester.getRect(find.byType(GridView)), boardBefore);
        expect(tester.takeException(), isNull);
      }
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'the player list shows the account with a character badge, a bot its character',
    (tester) async {
      await openGame(tester, me: 'p1');
      expect(find.byKey(const ValueKey('account-avatar-p1')), findsOneWidget);
      expect(find.byKey(const ValueKey('character-avatar-p1')), findsOneWidget);
      expect(find.byKey(const ValueKey('account-avatar-bot')), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
}
