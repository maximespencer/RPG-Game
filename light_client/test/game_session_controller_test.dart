import 'dart:async';

import 'package:flutter_application_1/features/game/data/game_models.dart';
import 'package:flutter_application_1/features/game/game_session_controller.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  late FakeAppSocket socket;
  late GameSessionController controller;

  setUp(() async {
    socket = FakeAppSocket()..connected = true;
    controller = GameSessionController(
      initialGame: GameStateSnapshot.fromJson(_game),
      playerId: 'p1',
      socket: socket,
    );
    await controller.start();
  });

  tearDown(() => controller.dispose());

  test('mirrors turn and timer events confirmed by the server', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('timerTick', {'remaining': 3});

    expect(controller.turnPhase, TurnPhase.transition);
    expect(controller.nextPlayer?.playerId, 'p1');
    expect(controller.secondsRemaining, 3);
    expect(controller.isMyTurn, isFalse);

    socket.receive('startTurn');

    expect(controller.turnPhase, TurnPhase.active);
    expect(controller.currentPlayer?.playerId, 'p1');
    expect(controller.isMyTurn, isTrue);
  });

  test(
    'registers turn listeners before an asynchronous connection completes',
    () async {
      controller.dispose();
      socket = FakeAppSocket();
      final connection = Completer<void>();
      socket.onConnect = () => connection.future;
      controller = GameSessionController(
        initialGame: GameStateSnapshot.fromJson(_game),
        playerId: 'p1',
        socket: socket,
      );

      final startup = controller.start();
      socket.receive('nextTurnCountdown', {'nextPlayer': _player});
      socket.receive('startTurn');

      expect(controller.isMyTurn, isTrue);
      expect(
        socket.sent.any((message) => message.event == 'getMovementState'),
        isTrue,
      );

      connection.complete();
      await startup;
    },
  );

  test('replaces players and board only after server events', () {
    final updatedPlayer = {..._player, 'nLifePoints': 2};
    socket.receive('playersUpdated', [updatedPlayer]);
    socket.receive('BoardUpdated', {
      'tiles': [
        {
          'type': 'Ice',
          'position': {'x': 0, 'y': 0},
          'items': <dynamic>[],
          'player': updatedPlayer,
        },
      ],
    });

    expect(controller.me?.lifePoints, 2);
    expect(controller.board.tiles.single.type, TileType.ice);
  });

  test(
    'resynchronizes the board from movement state and ignores another room',
    () {
      final iceBoard = {
        'tiles': [
          {
            'type': 'Ice',
            'position': {'x': 0, 'y': 0},
            'items': <dynamic>[],
            'player': _player,
          },
        ],
      };

      socket.receive('movementState', {
        'roomId': 'another-room',
        'playerId': 'p1',
        'movesRemaining': 3,
        'accessiblePositions': <dynamic>[],
        'board': iceBoard,
      });
      expect(controller.board.tiles.single.type, TileType.moon);

      socket.receive('movementState', {
        'roomId': 'room1',
        'playerId': 'p1',
        'movesRemaining': 3,
        'accessiblePositions': <dynamic>[],
        'board': iceBoard,
      });
      expect(controller.board.tiles.single.type, TileType.ice);
    },
  );

  test('end turn sends an intention only during my active turn', () {
    controller.endTurn();
    expect(socket.sent.where((message) => message.event == 'endTurn'), isEmpty);

    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.endTurn();

    final message = socket.sent.last;
    expect(message.event, 'endTurn');
    expect(message.data, 'room1');
  });

  test('timer end finishes my active turn like the heavy client', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    socket.receive('timerEnd');

    final endTurns = socket.sent.where((message) => message.event == 'endTurn');
    expect(endTurns.length, 1);
    expect(endTurns.single.data, 'room1');
  });

  test('move sends only a direction and waits for the server result', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    socket.receive('movementState', {
      'roomId': 'room1',
      'playerId': 'p1',
      'movesRemaining': 4,
      'accessiblePositions': [
        {'x': 1, 'y': 0},
      ],
    });

    controller.requestMove(x: 1, y: 0);

    expect(controller.movePending, isTrue);
    expect(
      controller.isAccessible(
        const GameTile(
          type: TileType.moon,
          position: Position(x: 1, y: 0),
          items: [],
        ),
      ),
      isTrue,
    );
    expect(socket.sent.last.event, 'moveIntent');
    expect(socket.sent.last.data, {
      'roomId': 'room1',
      'direction': {'x': 1, 'y': 0},
    });

    socket.receive('movementRejected', {'message': 'Case inaccessible.'});
    expect(controller.movePending, isFalse);
    expect(controller.protocolError, 'Case inaccessible.');
  });

  test('sends only a target position for an interaction', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleActionMode();
    const tile = GameTile(
      type: TileType.closedDoor,
      position: Position(x: 1, y: 0),
      items: [],
    );

    controller.requestInteraction(tile);

    expect(socket.sent.last.event, 'interactionIntent');
    expect(socket.sent.last.data, {
      'roomId': 'room1',
      'targetPosition': {'x': 1, 'y': 0},
    });
    expect(controller.actionPending, isTrue);
  });

  test('uses the server-confirmed remaining action count', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleActionMode();
    controller.requestInteraction(
      const GameTile(
        type: TileType.closedDoor,
        position: Position(x: 1, y: 0),
        items: [],
      ),
    );

    socket.receive('interactionResolved', {
      'kind': 'door',
      'actionsRemaining': 0,
    });

    expect(controller.actionsRemaining, 0);
    expect(controller.actionMode, isFalse);
    expect(controller.actionPending, isFalse);
  });

  test('abandon sends the server request with the room only', () {
    controller.abandonGame();

    expect(socket.sent.last.event, 'abandonGame');
    expect(socket.sent.last.data, {'roomId': 'room1'});
  });

  test('debug mode is toggled by the organizer and mirrored from server', () {
    controller.toggleDebugMode();

    expect(controller.isDebug, isTrue);
    expect(socket.sent.last.event, 'debugMode');
    expect(socket.sent.last.data, {'roomId': 'room1', 'newState': true});

    socket.receive('debugMode', {'newState': false});
    expect(controller.isDebug, isFalse);
  });

  test('debug mode keeps step movement, as on the heavy client', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleDebugMode();

    controller.requestMove(x: 1, y: 0);
    expect(socket.sent.last.event, 'moveIntent');
  });

  test('debug jump preserves the action even with no movement points left', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleDebugMode();
    const destination = GameTile(
      type: TileType.moon,
      position: Position(x: 1, y: 0),
      items: [],
    );
    controller.requestDebugJump(destination);
    socket.receive('currPlayerMoved', {
      'roomId': 'room1',
      'board': _game['board'],
      'newPosition': {'x': 1, 'y': 0},
      'moveType': 'debugJump',
    });
    socket.receive('movementState', {
      'roomId': 'room1',
      'playerId': 'p1',
      'movesRemaining': 0,
      'accessiblePositions': <dynamic>[],
    });
    expect(controller.actionsRemaining, 1);
    expect(controller.isMyTurn, isTrue);

    controller.toggleActionMode();
    expect(socket.sent.last.event, 'getInteractionState');
    socket.receive('interactionState', {
      'actionablePositions': [
        {'x': 2, 'y': 0},
      ],
    });
    const door = GameTile(
      type: TileType.closedDoor,
      position: Position(x: 2, y: 0),
      items: [],
    );
    expect(controller.isActionable(door), isTrue);
    controller.requestInteraction(door);
    expect(socket.sent.last.event, 'interactionIntent');
    expect(controller.actionPending, isTrue);

    socket.receive('interactionResolved', {
      'kind': 'door',
      'actionsRemaining': 0,
    });
    expect(controller.actionPending, isFalse);
    expect(controller.actionsRemaining, 0);
    controller.toggleActionMode();
    expect(controller.actionMode, isFalse);
  });

  test(
    'refreshes action targets after a debug jump arrives in action mode',
    () {
      socket.receive('nextTurnCountdown', {'nextPlayer': _player});
      socket.receive('startTurn');
      controller.toggleDebugMode();
      controller.requestDebugJump(
        const GameTile(
          type: TileType.moon,
          position: Position(x: 1, y: 0),
          items: [],
        ),
      );
      controller.toggleActionMode();
      socket.receive('interactionState', {
        'actionablePositions': [
          {'x': 0, 'y': 1},
        ],
      });
      socket.receive('currPlayerMoved', {
        'roomId': 'room1',
        'board': _game['board'],
        'newPosition': {'x': 1, 'y': 0},
        'moveType': 'debugJump',
      });
      expect(
        socket.sent.where((message) => message.event == 'getInteractionState'),
        hasLength(2),
      );
      const oldTarget = GameTile(
        type: TileType.closedDoor,
        position: Position(x: 0, y: 1),
        items: [],
      );
      expect(controller.isActionable(oldTarget), isFalse);
      socket.receive('interactionState', {
        'actionablePositions': [
          {'x': 2, 'y': 0},
        ],
      });
      const newTarget = GameTile(
        type: TileType.closedDoor,
        position: Position(x: 2, y: 0),
        items: [],
      );
      expect(controller.isActionable(newTarget), isTrue);
      controller.requestInteraction(newTarget);
      expect(socket.sent.last.event, 'interactionIntent');
    },
  );

  test('refreshes action targets after an interaction is rejected', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleActionMode();
    controller.requestInteraction(
      const GameTile(
        type: TileType.closedDoor,
        position: Position(x: 1, y: 0),
        items: [],
      ),
    );
    socket.receive('interactionRejected', {'message': 'Interaction invalide.'});
    expect(controller.actionPending, isFalse);
    expect(controller.actionMode, isTrue);
    expect(controller.actionsRemaining, 1);
    expect(socket.sent.last.event, 'getInteractionState');
  });

  test('debug jump is sent during the active turn', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    controller.toggleDebugMode();
    const destination = GameTile(
      type: TileType.moon,
      position: Position(x: 1, y: 0),
      items: [],
    );

    controller.requestDebugJump(destination);
    expect(socket.sent.last.event, 'playerMoved');
    expect(socket.sent.last.data, {
      'roomId': 'room1',
      'newPosition': {'x': 1, 'y': 0},
      'moveType': 'debugJump',
    });
  });

  test('ends only when the server reports no movement and no action', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');
    socket.receive('movementState', {
      'roomId': 'room1',
      'playerId': 'p1',
      'movesRemaining': 0,
      'accessiblePositions': <dynamic>[],
    });

    expect(socket.sent.where((message) => message.event == 'endTurn'), isEmpty);

    socket.receive('interactionResolved', {
      'kind': 'door',
      'actionsRemaining': 0,
    });

    expect(socket.sent.where((message) => message.event == 'endTurn'), isEmpty);

    socket.receive('movementState', {
      'roomId': 'room1',
      'playerId': 'p1',
      'movesRemaining': 0,
      'accessiblePositions': <dynamic>[],
    });
    final endTurns = socket.sent.where((message) => message.event == 'endTurn');
    expect(endTurns.length, 1);
    expect(endTurns.single.data, 'room1');
  });

  test('does not end the turn before server reachability is available', () {
    socket.receive('nextTurnCountdown', {'nextPlayer': _player});
    socket.receive('startTurn');

    // The game gateway initially publishes only the movement points. The
    // movement gateway follows with the authoritative reachable positions.
    socket.receive('movementState', {
      'roomId': 'room1',
      'playerId': 'p1',
      'movesRemaining': 6,
    });

    expect(socket.sent.where((message) => message.event == 'endTurn'), isEmpty);
  });

  test('exposes game termination and abandon acknowledgements', () async {
    final termination = controller.gameTerminations.first;
    socket.receive('gameTerminated', 'Partie terminÃ©e.');
    expect(await termination, GameNotice.terminated);

    final abandoned = controller.gameAbandons.first;
    socket.receive('abandonGame', 'Tu as abandonnÃ© la partie.');
    await abandoned;
  });

  group('joining a game in progress', () {
    GameSessionController joined({required bool isTurnStarting}) =>
        GameSessionController(
          initialGame: GameStateSnapshot.fromJson(_game),
          playerId: 'p2',
          socket: socket,
          isTurnStarting: isTurnStarting,
        );

    test(
      'shows the turn already going on as the turn of the current player',
      () {
        final joiner = joined(isTurnStarting: false);
        addTearDown(joiner.dispose);

        expect(joiner.turnPhase, TurnPhase.active);
        expect(joiner.currentPlayer?.playerId, 'p1');
        expect(joiner.isMyTurn, isFalse);
      },
    );

    test('shows the countdown to the turn of the current player', () {
      final joiner = joined(isTurnStarting: true);
      addTearDown(joiner.dispose);

      expect(joiner.turnPhase, TurnPhase.transition);
      expect(joiner.nextPlayer?.playerId, 'p1');
    });
  });

  test('removes every socket listener on dispose', () {
    controller.dispose();

    expect(socket.handlers['playersUpdated'], isEmpty);
    expect(socket.handlers['BoardUpdated'], isEmpty);
    expect(socket.handlers['timerTick'], isEmpty);

    controller = GameSessionController(
      initialGame: GameStateSnapshot.fromJson(_game),
      playerId: 'p1',
      socket: socket,
    );
  });
}

const _player = {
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

const _game = {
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
        'player': _player,
      },
    ],
  },
  'boardSize': 10,
  'isDebug': false,
  'gameMode': 'Classique',
  'players': [_player],
  'currPlayer': _player,
};
