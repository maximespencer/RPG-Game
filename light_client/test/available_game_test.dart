import 'package:flutter_application_1/features/join/data/available_game.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('converts a heavy-client game into an available game card', () {
    final game = AvailableGame.fromJson({
      'roomId': 'room-1',
      'mapId': 'map-1',
      'boardSize': '10',
      'maxPlayers': 2,
      'gameMode': 'Classique',
      'access': 'friendsOnly',
      'players': [
        {
          'character': {
            'characterName': 'Oriona Quill',
            'avatarSelected': {
              'avatar': 'assets/images/avatar4.webp',
              'isTaken': true,
            },
          },
        },
      ],
    });

    expect(game.roomId, 'room-1');
    expect(game.organizer, 'Oriona Quill');
    expect(game.boardSize, 10);
    expect(game.playerCount, 1);
    expect(game.maxPlayers, 2);
    expect(game.avatarImages, ['assets/avatars/avatar4.webp']);
    expect(game.playerNames, ['Oriona Quill']);
    expect(game.mode, 'Classique');
    expect(game.isFriendsOnly, isTrue);
    expect(game.entryFee, 0);
  });

  test('reads the entry price of a paying game', () {
    final game = AvailableGame.fromJson({
      'roomId': 'room-1',
      'boardSize': 10,
      'maxPlayers': 2,
      'entryFee': 25,
      'players': <dynamic>[],
    });

    expect(game.entryFee, 25);
  });

  test('reads the map preview sent with the game (3.5.1.3)', () {
    final game = AvailableGame.fromJson({
      'roomId': 'room-1',
      'boardSize': 10,
      'maxPlayers': 2,
      'players': const [],
      'mapImage': 'data:image/jpeg;base64,AAAA',
    });

    expect(game.mapImage, 'data:image/jpeg;base64,AAAA');
  });

  test('has no map preview when the server sends none', () {
    for (final mapImage in [null, '']) {
      final game = AvailableGame.fromJson({
        'roomId': 'room-1',
        'boardSize': 10,
        'maxPlayers': 2,
        'players': const [],
        'mapImage': mapImage,
      });

      expect(game.mapImage, isNull);
    }
  });

  test('names the flagged organizer, not the first player in turn order', () {
    Map<String, dynamic> player(String name, {bool organizer = false}) => {
      'isOrganizer': organizer,
      'isActive': true,
      'character': {
        'characterName': name,
        'avatarSelected': {'avatar': 'assets/images/avatar1.webp'},
      },
    };
    final game = AvailableGame.fromJson({
      'roomId': 'room-1',
      'boardSize': 15,
      'maxPlayers': 4,
      'hasStarted': true,
      // A started game lists its players by turn: a virtual player first.
      'players': [player('Solarion'), player('Host', organizer: true)],
    });

    expect(game.organizer, 'Host');
  });

  test('reads whether the game is full (3.5.1.5)', () {
    AvailableGame parse(Object? isFull) => AvailableGame.fromJson({
      'roomId': 'room-1',
      'boardSize': 10,
      'maxPlayers': 2,
      'players': const [],
      'isFull': isFull,
    });

    expect(parse(true).isFull, isTrue);
    expect(parse(false).isFull, isFalse);
    expect(parse(null).isFull, isFalse);
  });
}
