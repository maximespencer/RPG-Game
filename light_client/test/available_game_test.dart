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
}
