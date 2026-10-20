import 'dart:convert';

import 'package:flutter_application_1/features/character/character_draft.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  late FakeAppSocket socket;
  late CharacterGameService service;

  CharacterDraft draft() => CharacterDraft()
    ..avatar = 3
    ..bonus = AttributeBonus.life
    ..combat = CombatBonus.attack;

  Map<String, dynamic> listed(String playerId) => {
    'playerId': playerId,
    'character': {'characterName': 'Bob'},
  };

  String sentPlayerId() =>
      (socket.sent.last.data as Map)['player']['playerId'] as String;

  setUp(() {
    socket = FakeAppSocket()..connected = true;
    service = CharacterGameService(
      appSocket: socket,
      client: MockClient(
        (_) async =>
            http.Response(jsonEncode({'_id': 'map1', 'size': 15}), 200),
      ),
    );
  });

  test('joining waits until the server lists the player', () async {
    var done = false;
    final join = service
        .save(draft: draft(), roomId: 'room1', maxPlayers: 4)
        .then((session) {
          done = true;
          return session;
        });
    await Future<void>.delayed(Duration.zero);
    expect(socket.sent.last.event, 'joinGame');

    // An update that does not list us (another player joined) settles nothing.
    socket.receive('playersUpdated', [listed('someone-else')]);
    await Future<void>.delayed(Duration.zero);
    expect(done, isFalse);

    socket.receive('playersUpdated', [
      listed('someone-else'),
      listed(sentPlayerId()),
    ]);
    final session = await join;
    expect(session.roomId, 'room1');
    expect(session.isOrganizer, isFalse);
  });

  test(
    'a refused join fails with a readable message instead of opening the room',
    () async {
      final join = service.save(draft: draft(), roomId: 'room1', maxPlayers: 4);
      await Future<void>.delayed(Duration.zero);

      socket.receive('error', {
        'code': 'INVALID_DATA',
        'message': 'AvatarNotFound',
      });

      await expectLater(
        join,
        throwsA(
          isA<GameRequestException>().having(
            (e) => e.message,
            'message',
            'Cet avatar a déjà été choisi.',
          ),
        ),
      );
    },
  );

  test('a full room fails the join', () async {
    final join = service.save(draft: draft(), roomId: 'room1', maxPlayers: 2);
    await Future<void>.delayed(Duration.zero);

    socket.receive('gameInaccessible', 'La partie est verrouillée.');

    await expectLater(
      join,
      throwsA(
        isA<GameRequestException>().having(
          (e) => e.message,
          'message',
          'La partie est verrouillée.',
        ),
      ),
    );
  });

  test('handlers are removed once the join is settled', () async {
    final join = service.save(draft: draft(), roomId: 'room1', maxPlayers: 4);
    await Future<void>.delayed(Duration.zero);
    socket.receive('playersUpdated', [listed(sentPlayerId())]);
    await join;

    expect(socket.handlers['playersUpdated'] ?? const [], isEmpty);
    expect(socket.handlers['error'] ?? const [], isEmpty);
    expect(socket.handlers['gameInaccessible'] ?? const [], isEmpty);
  });

  test('fetches the selected map with the session token', () async {
    http.Request? seen;
    final authed = CharacterGameService(
      appSocket: socket,
      accessToken: () => 'tok',
      client: MockClient((request) async {
        seen = request;
        return http.Response('', 404);
      }),
    );

    await expectLater(
      authed.save(draft: draft(), mapId: 'map1'),
      throwsA(isA<StateError>()),
    );
    expect(seen?.url.path, '/api/maps/map1');
    expect(seen?.headers['Authorization'], 'Bearer tok');
  });

  test(
    'the player is named by the server after its account (3.5.1.9)',
    () async {
      final join = service.save(draft: draft(), roomId: 'room1', maxPlayers: 4);
      await Future<void>.delayed(Duration.zero);
      final sent = (socket.sent.last.data as Map)['player'] as Map;
      expect((sent['character'] as Map)['characterName'], isNull);

      socket.receive('playersUpdated', [listed(sentPlayerId())]);

      expect((await join).playerName, 'Bob');
    },
  );

  test('creating a game still resolves on newGameCreated', () async {
    final create = service.save(draft: draft(), mapId: 'map1');
    await Future<void>.delayed(const Duration(milliseconds: 10));
    expect(socket.sent.last.event, 'createGame');

    socket.receive('newGameCreated', {'roomId': 'new-room', 'maxPlayers': 4});

    final session = await create;
    expect(session.roomId, 'new-room');
    expect(session.isOrganizer, isTrue);
  });

  group('form events, as the heavy character form hears them', () {
    test('an organizer departure is reported', () async {
      final departures = <String>[];
      service.organizerDepartures.listen(departures.add);
      await service.watch();

      socket.receive('organizerLeft', 'L’organisateur a quitté la salle.');
      await Future<void>.delayed(Duration.zero);

      expect(departures, ['L’organisateur a quitté la salle.']);
    });

    test('a lock is reported with its message, plain or wrapped', () async {
      final locks = <String>[];
      service.gameLocks.listen(locks.add);
      await service.watch();

      socket.receive('gameInaccessible', 'La partie est verrouillée.');
      socket.receive('gameInaccessible', {
        'message': 'La partie a commencé.',
        'roomId': 'room1',
      });
      await Future<void>.delayed(Duration.zero);

      expect(locks, ['La partie est verrouillée.', 'La partie a commencé.']);
    });

    test('an unlock is reported', () async {
      var unlocks = 0;
      service.gameUnlocks.listen((_) => unlocks++);
      await service.watch();

      socket.receive('gameAccessible');
      await Future<void>.delayed(Duration.zero);

      expect(unlocks, 1);
    });

    test('a deleted map is reported with its id', () async {
      final maps = <String>[];
      service.deletedMaps.listen(maps.add);
      await service.watch();

      socket.receive('mapDeleted', 'map1');
      await Future<void>.delayed(Duration.zero);

      expect(maps, ['map1']);
    });

    test('dispose stops listening to all of them', () async {
      await service.watch();
      service.dispose();

      for (final event in [
        'organizerLeft',
        'gameInaccessible',
        'gameAccessible',
        'mapDeleted',
      ]) {
        expect(socket.handlers[event] ?? const [], isEmpty, reason: event);
      }
    });
  });
}
