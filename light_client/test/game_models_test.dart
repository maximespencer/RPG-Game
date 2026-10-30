import 'package:flutter_application_1/features/game/data/game_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const player = {
    'character': {
      'characterName': 'Luna',
      'avatarSelected': {
        'avatar': 'assets/images/avatar1.webp',
        'isTaken': true,
      },
      'bonusPlus2': 'speed',
      'diceBonus': 'attack',
    },
    'isOrganizer': false,
    'isActive': true,
    'socketId': 'socket-1',
    'playerId': 'player-1',
    'nWins': 1,
    'nLifePoints': 6,
    'position': {'x': 2, 'y': 3},
    'initPosition': {'x': 0, 'y': 0},
    'hasFlag': true,
  };

  Map<String, dynamic> initialization({String mode = 'Capture the flag'}) => {
    'game': {
      'roomId': '1234',
      'mapId': 'map-1',
      'maxPlayers': 4,
      'isLocked': true,
      'board': {
        'tiles': [
          {
            'type': 'Teleportation',
            'position': {'x': 2, 'y': 3},
            'items': [
              {'type': 'Flag'},
            ],
            'player': player,
            'teleportationData': {'sharedId': 'portal-1', 'pairIndex': 0},
          },
        ],
      },
      'boardSize': 10,
      'isDebug': false,
      'gameMode': mode,
      'players': [player],
      'currPlayer': player,
      'teams': [
        {
          'name': 'équipe rouge',
          'members': [player],
        },
      ],
    },
  };

  test('parses the server gameInitialization envelope', () {
    final game = GameStateSnapshot.fromInitializationEvent(initialization());

    expect(game.roomId, '1234');
    expect(game.mode, GameMode.ctf);
    expect(game.players.single.character.name, 'Luna');
    expect(game.players.single.hasFlag, isTrue);
    expect(game.currentPlayer?.playerId, 'player-1');
    expect(game.board.tiles.single.type, TileType.teleportation);
    expect(game.board.tiles.single.items.single.type, 'Flag');
    expect(game.board.tiles.single.teleportationSharedId, 'portal-1');
    expect(game.board.tiles.single.teleportationPairIndex, 0);
    expect(game.teams.single.members.single.playerId, 'player-1');
    expect(game.playerById('player-1')?.lifePoints, 6);
  });

  test('reads whether the game takes drop-ins (frozen once started)', () {
    final payload = initialization();
    expect(
      GameStateSnapshot.fromInitializationEvent(payload).isDropInDropOut,
      isFalse,
    );

    (payload['game'] as Map<String, dynamic>)['isDropInDropOut'] = true;
    expect(
      GameStateSnapshot.fromInitializationEvent(payload).isDropInDropOut,
      isTrue,
    );
  });

  test('supports a classic game without optional teams', () {
    final payload = initialization(mode: 'Classique');
    (payload['game'] as Map<String, dynamic>).remove('teams');

    final game = GameStateSnapshot.fromInitializationEvent(payload);

    expect(game.mode, GameMode.classic);
    expect(game.teams, isEmpty);
  });

  test('rejects an unknown game mode instead of guessing', () {
    expect(
      () => GameStateSnapshot.fromInitializationEvent(
        initialization(mode: 'Inconnu'),
      ),
      throwsFormatException,
    );
  });

  test('rejects an incomplete initialization payload', () {
    expect(
      () => GameStateSnapshot.fromInitializationEvent({
        'game': {'roomId': '1'},
      }),
      throwsFormatException,
    );
  });
}
