/// Wire models mirroring the contracts in `common/interfaces`.
///
/// They deliberately contain no game rules. The server remains authoritative;
/// the light client only deserializes and presents confirmed state.
enum GameMode {
  classic('Classique'),
  ctf('Capture the flag');

  const GameMode(this.wireValue);
  final String wireValue;

  static GameMode fromWire(Object? value) => values.firstWhere(
    (mode) => mode.wireValue == value,
    orElse: () => throw FormatException('Mode de jeu inconnu: $value'),
  );
}

enum TileType {
  sky('Sky'),
  ice('Ice'),
  teleportation('Teleportation'),
  openedDoor('OpenedDoor'),
  closedDoor('ClosedDoor'),
  wall('Wall'),
  moon('Moon');

  const TileType(this.wireValue);
  final String wireValue;

  static TileType fromWire(Object? value) => values.firstWhere(
    (type) => type.wireValue == value,
    orElse: () => throw FormatException('Type de case inconnu: $value'),
  );
}

class Position {
  const Position({required this.x, required this.y});

  factory Position.fromJson(Object? json) {
    final map = _jsonMap(json, 'position');
    return Position(
      x: _jsonInt(map['x'], 'position.x'),
      y: _jsonInt(map['y'], 'position.y'),
    );
  }

  final int x;
  final int y;
}

class GameCharacter {
  const GameCharacter({
    required this.name,
    required this.avatar,
    required this.attributeBonus,
    required this.diceBonus,
  });

  factory GameCharacter.fromJson(Object? json) {
    final map = _jsonMap(json, 'character');
    final avatar = map['avatarSelected'];
    return GameCharacter(
      name: map['characterName']?.toString(),
      avatar: avatar is Map ? avatar['avatar']?.toString() : null,
      attributeBonus: map['bonusPlus2']?.toString(),
      diceBonus: map['diceBonus']?.toString(),
    );
  }

  final String? name;
  final String? avatar;
  final String? attributeBonus;
  final String? diceBonus;
}

class GamePlayer {
  const GamePlayer({
    required this.character,
    required this.isOrganizer,
    required this.isActive,
    required this.socketId,
    required this.playerId,
    required this.wins,
    required this.lifePoints,
    this.position,
    this.initialPosition,
    this.hasFlag = false,
    this.isVirtual = false,
    this.profile,
    this.isFrozen = false,
    this.accountNameColor,
    this.accountAvatar,
  });

  factory GamePlayer.fromJson(Object? json) {
    final map = _jsonMap(json, 'player');
    return GamePlayer(
      character: GameCharacter.fromJson(map['character']),
      isOrganizer: map['isOrganizer'] == true,
      isActive: map['isActive'] == true,
      socketId: map['socketId']?.toString() ?? '',
      playerId: _jsonString(map['playerId'], 'player.playerId'),
      wins: _jsonInt(map['nWins'], 'player.nWins'),
      lifePoints: _jsonInt(map['nLifePoints'], 'player.nLifePoints'),
      position: map['position'] == null
          ? null
          : Position.fromJson(map['position']),
      initialPosition: map['initPosition'] == null
          ? null
          : Position.fromJson(map['initPosition']),
      hasFlag: map['hasFlag'] == true,
      isVirtual: map['isVirtual'] == true,
      profile: map['profile']?.toString(),
      isFrozen: map['isFrozen'] == true,
      accountNameColor: map['accountNameColor'] as String?,
      accountAvatar: map['accountAvatar'] as String?,
    );
  }

  final GameCharacter character;
  final bool isOrganizer;
  final bool isActive;
  final String socketId;
  final String playerId;
  final int wins;
  final int lifePoints;
  final Position? position;
  final Position? initialPosition;
  final bool hasFlag;
  final bool isVirtual;
  final String? profile;
  final bool isFrozen;

  /// The account's equipped username color (a name-color item id), null for
  /// the default color or a virtual player.
  final String? accountNameColor;

  /// The account's avatar (3.4.1.4), set by the server for a human player;
  /// null for a virtual player, which has no account.
  final String? accountAvatar;
}

class BoardItem {
  const BoardItem({required this.type});

  factory BoardItem.fromJson(Object? json) {
    final map = _jsonMap(json, 'item');
    return BoardItem(type: _jsonString(map['type'], 'item.type'));
  }

  final String type;
}

class GameTile {
  const GameTile({
    required this.type,
    required this.position,
    required this.items,
    this.player,
    this.teleportationSharedId,
    this.teleportationPairIndex,
  });

  factory GameTile.fromJson(Object? json) {
    final map = _jsonMap(json, 'tile');
    final teleportation = map['teleportationData'];
    return GameTile(
      type: TileType.fromWire(map['type']),
      position: Position.fromJson(map['position']),
      items: _jsonList(
        map['items'],
        'tile.items',
      ).map(BoardItem.fromJson).toList(growable: false),
      player: map['player'] == null ? null : GamePlayer.fromJson(map['player']),
      teleportationSharedId: teleportation is Map
          ? teleportation['sharedId']?.toString()
          : null,
      teleportationPairIndex: teleportation is Map
          ? int.tryParse('${teleportation['pairIndex']}')
          : null,
    );
  }

  final TileType type;
  final Position position;
  final List<BoardItem> items;
  final GamePlayer? player;
  final String? teleportationSharedId;
  final int? teleportationPairIndex;
}

class GameBoard {
  const GameBoard({required this.tiles});

  factory GameBoard.fromJson(Object? json) {
    final map = _jsonMap(json, 'board');
    return GameBoard(
      tiles: _jsonList(
        map['tiles'],
        'board.tiles',
      ).map(GameTile.fromJson).toList(growable: false),
    );
  }

  final List<GameTile> tiles;
}

class GameTeam {
  const GameTeam({required this.name, required this.members});

  factory GameTeam.fromJson(Object? json) {
    final map = _jsonMap(json, 'team');
    return GameTeam(
      name: _jsonString(map['name'], 'team.name'),
      members: _jsonList(
        map['members'],
        'team.members',
      ).map(GamePlayer.fromJson).toList(growable: false),
    );
  }

  final String name;
  final List<GamePlayer> members;
}

class GameStateSnapshot {
  const GameStateSnapshot({
    required this.roomId,
    required this.mapId,
    required this.maxPlayers,
    required this.isLocked,
    required this.board,
    required this.boardSize,
    required this.isDebug,
    required this.mode,
    required this.players,
    required this.teams,
    this.currentPlayer,
    this.isDropInDropOut = false,
  });

  /// Parses the `game` object itself, not the `{ game: ... }` event envelope.
  factory GameStateSnapshot.fromJson(Object? json) {
    final map = _jsonMap(json, 'game');
    return GameStateSnapshot(
      roomId: _jsonString(map['roomId'], 'game.roomId'),
      mapId: _jsonString(map['mapId'], 'game.mapId'),
      maxPlayers: _jsonInt(map['maxPlayers'], 'game.maxPlayers'),
      isLocked: map['isLocked'] == true,
      board: GameBoard.fromJson(map['board']),
      boardSize: _jsonInt(map['boardSize'], 'game.boardSize'),
      isDebug: map['isDebug'] == true,
      mode: GameMode.fromWire(map['gameMode']),
      players: _jsonList(
        map['players'],
        'game.players',
      ).map(GamePlayer.fromJson).toList(growable: false),
      teams: map['teams'] == null
          ? const []
          : _jsonList(
              map['teams'],
              'game.teams',
            ).map(GameTeam.fromJson).toList(growable: false),
      currentPlayer: map['currPlayer'] == null
          ? null
          : GamePlayer.fromJson(map['currPlayer']),
      isDropInDropOut: map['isDropInDropOut'] == true,
    );
  }

  factory GameStateSnapshot.fromInitializationEvent(Object? payload) {
    final envelope = _jsonMap(payload, 'gameInitialization');
    return GameStateSnapshot.fromJson(envelope['game']);
  }

  final String roomId;
  final String mapId;
  final int maxPlayers;
  final bool isLocked;
  final GameBoard board;
  final int boardSize;
  final bool isDebug;
  final GameMode mode;
  final List<GamePlayer> players;
  final List<GameTeam> teams;
  final GamePlayer? currentPlayer;

  /// Chosen in the waiting room, frozen once the game starts: a player who
  /// leaves may come back while a seat is free.
  final bool isDropInDropOut;

  GamePlayer? playerById(String playerId) {
    for (final player in players) {
      if (player.playerId == playerId) return player;
    }
    return null;
  }
}

Map<String, dynamic> _jsonMap(Object? value, String field) {
  if (value is! Map) throw FormatException('$field must be a JSON object.');
  return value.map((key, value) => MapEntry(key.toString(), value));
}

List<dynamic> _jsonList(Object? value, String field) {
  if (value is! List) throw FormatException('$field must be a JSON list.');
  return value;
}

String _jsonString(Object? value, String field) {
  if (value is! String || value.isEmpty) {
    throw FormatException('$field must be a non-empty string.');
  }
  return value;
}

int _jsonInt(Object? value, String field) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  final parsed = int.tryParse(value?.toString() ?? '');
  if (parsed == null) throw FormatException('$field must be an integer.');
  return parsed;
}
