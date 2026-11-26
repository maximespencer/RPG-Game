import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/chat/active_room.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';
import 'package:flutter_application_1/features/friends/friends_scope.dart';
import 'package:flutter_application_1/features/friends/friends_state.dart';
import 'package:flutter_application_1/features/game/game_page.dart';
import 'package:flutter_application_1/features/home/home_page.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_page.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/features/wallet/wallet_scope.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_friends.dart';
import 'helpers/fake_wallet.dart';

// The waiting room's modals must match the heavy client's wait page.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;
  late FakeAuthService authService;
  late AuthState auth;
  // Home (where the room leads back to) needs them.
  late FriendsState friends;
  late WalletState wallet;

  setUp(() {
    socket = FakeAppSocket()..connected = true;
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    friends = FriendsState(
      auth: auth,
      api: FakeFriendsApi()
        ..snapshot = const FriendsSnapshot(
          friends: [],
          incomingRequests: [],
          outgoingRequests: [],
        ),
      socket: socket,
      profileChanges: FakeFriendProfileChanges(),
    );
    wallet = WalletState(auth: auth, api: FakeWalletApi(), socket: socket);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
    addTearDown(friends.dispose);
    addTearDown(wallet.dispose);
  });

  Future<void> openRoom(WidgetTester tester, {bool isOrganizer = false}) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: FriendsScope(
          state: friends,
          child: WalletScope(
            state: wallet,
            child: MaterialApp(
              locale: const Locale('fr'),
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              home: WaitingRoomPage(
                session: GameSession(
                  roomId: 'room1',
                  maxPlayers: 2,
                  playerId: 'p1',
                  playerName: 'Bob',
                  isOrganizer: isOrganizer,
                ),
                service: WaitingRoomService(appSocket: socket),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  bool quitSent() => socket.sent.any((m) => m.event == 'playerQuit');

  const leaveWarning =
      'Tu es sur le point de quitter la salle d’attente. Continuer ?';

  testWidgets(
    'a human shows its account avatar with its character as a badge (3.4.1.4)',
    (tester) async {
      await openRoom(tester);
      socket.receive('playersUpdated', [
        {
          'playerId': 'p1',
          'isOrganizer': true,
          'accountAvatar': 'assets/profile-avatars/profile5.webp',
          'character': {
            'characterName': 'Bob',
            'avatarSelected': {'avatar': 'assets/images/avatar3.webp'},
          },
        },
        {
          'playerId': 'bot',
          'isVirtual': true,
          'character': {
            'characterName': 'Starblaze',
            'avatarSelected': {'avatar': 'assets/images/avatar8.webp'},
          },
        },
      ]);
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey('account-avatar-p1')), findsOneWidget);
      expect(find.byKey(const ValueKey('character-avatar-p1')), findsOneWidget);
      // A virtual player has no account: only its character is shown.
      expect(find.byKey(const ValueKey('account-avatar-bot')), findsNothing);
      expect(
        find.image(const AssetImage('assets/avatars/avatar8.webp')),
        findsOneWidget,
      );
    },
  );

  testWidgets('logout asks first, like the heavy wait page', (tester) async {
    await openRoom(tester);

    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    expect(find.text(leaveWarning), findsOneWidget);
    expect(find.text('Annuler'), findsOneWidget);
    expect(find.text('Confirmer'), findsOneWidget);
    expect(quitSent(), isFalse);
    expect(authService.logoutCalls, 0);
  });

  testWidgets('Annuler keeps the player in the room', (tester) async {
    await openRoom(tester);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();

    expect(find.text(leaveWarning), findsNothing);
    expect(quitSent(), isFalse);
    expect(authService.logoutCalls, 0);
  });

  testWidgets(
    'leaving for the account page leads Back home, not to the creation pages',
    (tester) async {
      tester.view.physicalSize = const Size(2560, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.runAsync(() async {
        await auth.login(identifier: 'testName', password: 'password');
        await Future<void>.delayed(Duration.zero);
      });
      final navigatorKey = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        AuthScope(
          state: auth,
          child: FriendsScope(
            state: friends,
            child: WalletScope(
              state: wallet,
              child: MaterialApp(
                navigatorKey: navigatorKey,
                locale: const Locale('fr'),
                localizationsDelegates: AppLocalizations.localizationsDelegates,
                supportedLocales: AppLocalizations.supportedLocales,
                home: const Text('home-stub'),
              ),
            ),
          ),
        ),
      );
      navigatorKey.currentState!.push(
        MaterialPageRoute<void>(builder: (_) => const Text('creation-stub')),
      );
      navigatorKey.currentState!.push(
        MaterialPageRoute<void>(
          builder: (_) => WaitingRoomPage(
            session: const GameSession(
              roomId: 'room1',
              maxPlayers: 2,
              playerId: 'p1',
              playerName: 'Bob',
              isOrganizer: false,
            ),
            service: WaitingRoomService(appSocket: socket),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(
        find.byKey(const ValueKey('page-header-account-button')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirmer'));
      await tester.pumpAndSettle();
      expect(quitSent(), isTrue);

      navigatorKey.currentState!.pop();
      await tester.pumpAndSettle();

      expect(find.text('home-stub'), findsOneWidget);
      expect(find.text('creation-stub'), findsNothing);
    },
  );

  testWidgets('Confirmer leaves the room, then logs out', (tester) async {
    await openRoom(tester);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirmer'));
    await tester.pumpAndSettle();

    expect(quitSent(), isTrue);
    expect(authService.logoutCalls, 1);
  });

  // ChatShell sits beside the routes (InvasionApp.builder) and rebuilds on
  // ActiveRoom: entering or leaving a room must not notify it mid-build, or
  // the Partie channel stays unmounted and misses messages.
  testWidgets('entering and leaving update the chat drawer without errors', (
    tester,
  ) async {
    final navigator = GlobalKey<NavigatorState>();
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
          navigatorKey: navigator,
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          builder: (context, child) => Stack(
            children: [
              child!,
              ValueListenableBuilder<ActiveRoomInfo?>(
                valueListenable: ActiveRoom.instance.current,
                builder: (_, room, _) => Text(
                  'party:${room?.roomId}',
                  textDirection: TextDirection.ltr,
                ),
              ),
            ],
          ),
          home: const SizedBox(),
        ),
      ),
    );
    navigator.currentState!.push(
      MaterialPageRoute<void>(
        builder: (_) => WaitingRoomPage(
          session: const GameSession(
            roomId: 'room1',
            maxPlayers: 2,
            playerId: 'p1',
            playerName: 'Bob',
            isOrganizer: false,
          ),
          service: WaitingRoomService(appSocket: socket),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('party:room1'), findsOneWidget);

    navigator.currentState!.pop();
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('party:null'), findsOneWidget);
  });

  testWidgets('organizer starts once two players are present', (tester) async {
    await openRoom(tester, isOrganizer: true);
    socket.receive('playersUpdated', [_serverPlayer, _otherPlayer]);
    await tester.pumpAndSettle();

    final startButton = find.byKey(const ValueKey('start-game'));
    expect(tester.widget<OutlinedButton>(startButton).enabled, isTrue);
    await tester.tap(startButton);

    expect(socket.sent.last.event, 'startGame');
    expect(socket.sent.last.data, 'room1');
  });

  testWidgets('game initialization redirects without playerQuit', (
    tester,
  ) async {
    await openRoom(tester);

    socket.receive('gameInitialization', _gameInitialization());
    // Not pumpAndSettle: our marker on the board bobs for as long as we play.
    for (var frame = 0; frame < 10; frame++) {
      await tester.pump(const Duration(milliseconds: 100));
    }

    expect(find.byType(GamePage), findsOneWidget);
    expect(find.text('Jeu en cours...'), findsOneWidget);
    expect(quitSent(), isFalse);
  });

  testWidgets('initialization from another room is ignored', (tester) async {
    await openRoom(tester);
    final payload = _gameInitialization(roomId: 'other-room');

    socket.receive('gameInitialization', payload);
    await tester.pump();

    expect(find.byType(WaitingRoomPage), findsOneWidget);
    expect(find.byType(GamePage), findsNothing);
  });

  testWidgets('organizer departure returns a guest to home after the alert', (
    tester,
  ) async {
    await openRoom(tester);
    final expectedMessage = AppLocalizations.of(
      tester.element(find.byType(WaitingRoomPage)),
    ).waitingOrganizerLeftMessage;

    socket.receive('organizerLeft', 'L\u2019organisateur a quittÃ© la salle.');
    await tester.pumpAndSettle();
    expect(find.text(expectedMessage), findsOneWidget);

    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();

    expect(find.byType(HomePage), findsOneWidget);
    expect(find.byType(WaitingRoomPage), findsNothing);
  });
}

const _serverPlayer = {
  'character': {
    'characterName': 'Bob',
    'avatarSelected': {'avatar': 'assets/images/avatar1.webp', 'isTaken': true},
    'bonusPlus2': 'speed',
    'diceBonus': 'attack',
  },
  'isOrganizer': true,
  'isActive': true,
  'socketId': 'socket-1',
  'playerId': 'p1',
  'nWins': 0,
  'nLifePoints': 4,
  'position': {'x': 0, 'y': 0},
  'initPosition': {'x': 0, 'y': 0},
};

const _otherPlayer = {
  'character': {
    'characterName': 'Alice',
    'avatarSelected': {'avatar': 'assets/images/avatar2.webp', 'isTaken': true},
    'bonusPlus2': 'life',
    'diceBonus': 'defense',
  },
  'isOrganizer': false,
  'isActive': true,
  'socketId': 'socket-2',
  'playerId': 'p2',
  'nWins': 0,
  'nLifePoints': 4,
  'position': {'x': 1, 'y': 0},
  'initPosition': {'x': 1, 'y': 0},
};

Map<String, dynamic> _gameInitialization({String roomId = 'room1'}) => {
  'game': {
    'roomId': roomId,
    'mapId': 'map1',
    'maxPlayers': 2,
    'isLocked': true,
    'board': {
      'tiles': [
        {
          'type': 'Moon',
          'position': {'x': 0, 'y': 0},
          'items': <dynamic>[],
          'player': _serverPlayer,
        },
      ],
    },
    'boardSize': 10,
    'isDebug': false,
    'gameMode': 'Classique',
    'players': [_serverPlayer, _otherPlayer],
    'currPlayer': _serverPlayer,
  },
};
