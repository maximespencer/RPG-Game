import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import '../../shared/config/server_config.dart';
import '../../shared/game_access.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/auth_headers.dart';
import '../../shared/network/socket_events.dart';
import '../game/data/game_models.dart';
import 'character_draft.dart';

class GameSession {
  const GameSession({
    required this.roomId,
    required this.maxPlayers,
    required this.playerId,
    required this.playerName,
    required this.isOrganizer,
    this.gameMode,
  });

  final String roomId;
  final int maxPlayers;
  final String playerId;
  final String playerName;
  final bool isOrganizer;
  final String? gameMode;
}

/// A seat in a started game (drop-in): someone coming back gets their very own
/// player back, whatever character was sent.
class DropInSeat {
  const DropInSeat({
    required this.game,
    required this.playerId,
    required this.isTurnStarting,
  });

  final GameStateSnapshot game;
  final String playerId;
  final bool isTurnStarting;
}

/// What the server answered to a drop-in: a seat, or that a character has to
/// be made first ([seat] null).
class DropInOutcome {
  const DropInOutcome(this.seat);

  final DropInSeat? seat;
}

/// The server refused a create or join; [message] can be shown as is.
enum GameRequestErrorCode {
  locked,
  timeout,
  avatarTaken,
  playerNotFound,
  accessDenied,
  blockedDenied,
  entryCancelled,
  insufficientFunds,
  server,
}

class GameRequestException implements Exception {
  const GameRequestException(this.code, {this.locked = false});

  final GameRequestErrorCode code;

  /// Refused because the game is locked (gameInaccessible), which [CharacterGameService.gameLocks] also reports.
  final bool locked;

  @override
  String toString() => code.name;
}

class CharacterGameService {
  CharacterGameService({
    AppSocket? appSocket,
    http.Client? client,
    AccessTokenProvider? accessToken,
  }) : _appSocket = appSocket ?? AppSocket.instance,
       _client = client ?? http.Client(),
       _accessToken = accessToken ?? currentAccessToken;

  final AppSocket _appSocket;
  final http.Client _client;
  final AccessTokenProvider _accessToken;
  final _availableAvatars = StreamController<List<int>>.broadcast();
  final _organizerDepartures = StreamController<void>.broadcast();
  final _gameLocks = StreamController<void>.broadcast();
  final _gameUnlocks = StreamController<void>.broadcast();
  final _deletedMaps = StreamController<String>.broadcast();
  final _handlers = <String, void Function(dynamic)>{};
  bool _disposed = false;

  Stream<List<int>> get availableAvatars => _availableAvatars.stream;

  // What the heavy character form reacts to while a player fills it in.
  Stream<void> get organizerDepartures => _organizerDepartures.stream;
  Stream<void> get gameLocks => _gameLocks.stream;
  Stream<void> get gameUnlocks => _gameUnlocks.stream;
  Stream<String> get deletedMaps => _deletedMaps.stream;

  Future<void> watch() async {
    await _appSocket.connect();
    _listen(SocketEvents.organizerLeft, (_) => _organizerDepartures.add(null));
    _listen(SocketEvents.gameInaccessible, (_) => _gameLocks.add(null));
    _listen(SocketEvents.gameAccessible, (_) => _gameUnlocks.add(null));
    _listen(SocketEvents.mapDeleted, (mapId) {
      if (mapId != null) _deletedMaps.add(mapId.toString());
    });
  }

  Future<void> checkEntry(String roomId) async {
    await _appSocket.connect();
    await _exchange<bool>(
      send: () =>
          _appSocket.emit(SocketEvents.checkGameEntry, {'roomId': roomId}),
      settledBy: {
        SocketEvents.gameEntryChecked: (data) =>
            data is Map && data['roomId'] == roomId ? true : null,
      },
      failedBy: const [
        SocketEvents.error,
        SocketEvents.gameInaccessible,
        'disconnect',
      ],
    );
  }

  Future<void> prepareJoin(String roomId) async {
    await _appSocket.connect();
    void onAvatars(dynamic data) {
      if (data is! List) return;
      final available = <int>[];
      for (final value in data.whereType<Map>()) {
        if (value['isTaken'] == true) continue;
        final path = value['avatar']?.toString() ?? '';
        final match = RegExp(r'avatar(\d+)\.webp$').firstMatch(path);
        final avatar = int.tryParse(match?.group(1) ?? '');
        if (avatar != null) available.add(avatar);
      }
      _availableAvatars.add(available);
    }

    _listen(SocketEvents.availableAvatarsList, onAvatars);
    _listen(SocketEvents.availableAvatarsUpdated, onAvatars);
    _appSocket
      ..emit(SocketEvents.joinRoom, roomId)
      ..emit(SocketEvents.getAvailableAvatars, roomId);
  }

  // Events can still arrive between dispose and the socket dropping them.
  void _listen(String event, void Function(dynamic) handler) {
    void guarded(dynamic data) {
      if (!_disposed) handler(data);
    }

    _handlers[event] = guarded;
    _appSocket.on(event, guarded);
  }

  Future<GameSession> save({
    required CharacterDraft draft,
    String? mapId,
    String? roomId,
    int? maxPlayers,
    String? gameMode,
    GameAccess access = GameAccess.publicGame,
    int entryFee = 0,
  }) async {
    await _appSocket.connect();
    final playerId = _newPlayerId();
    final player = _playerJson(draft, playerId, isOrganizer: roomId == null);

    if (roomId != null) {
      // Only open the waiting room once the server lists this player: a join
      // can still be refused (avatar just taken, room full or cancelled).
      final playerName = await _exchange<String>(
        send: () => _appSocket.emit(SocketEvents.joinGame, {
          'roomId': roomId,
          'player': player,
        }),
        settledBy: {
          SocketEvents.playersUpdated: (data) => _nameOf(data, playerId),
        },
        failedBy: const [SocketEvents.error, SocketEvents.gameInaccessible],
      );
      return GameSession(
        roomId: roomId,
        maxPlayers: maxPlayers ?? 0,
        playerId: playerId,
        playerName: playerName,
        isOrganizer: false,
        gameMode: gameMode,
      );
    }

    if (mapId == null) throw StateError('Carte introuvable');
    final selectedMap = await _fetchMap(mapId);
    final game = await _createGame(selectedMap, player, access, entryFee);
    return GameSession(
      roomId: game['roomId'] as String,
      maxPlayers: int.parse(game['maxPlayers'].toString()),
      playerId: playerId,
      playerName: _nameOf(game['players'], playerId) ?? '',
      isOrganizer: true,
      gameMode: game['gameMode']?.toString(),
    );
  }

  /// The name the server gave this player: its account's username (3.5.1.9).
  static String? _nameOf(Object? players, String playerId) {
    if (players is! List) return null;
    for (final player in players.whereType<Map>()) {
      if (player['playerId'] != playerId) continue;
      final character = player['character'];
      return character is Map ? character['characterName'] as String? : null;
    }
    return null;
  }

  Future<Map<String, dynamic>> _fetchMap(String mapId) async {
    final response = await _client
        .get(
          Uri.parse('$serverUrl/api/maps/$mapId'),
          // The map API is authenticated: a map we may not play is a 404.
          headers: bearerHeaders(_accessToken()),
        )
        .timeout(const Duration(seconds: 10));
    if (response.statusCode != 200) throw StateError('Carte introuvable');
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> _createGame(
    Map<String, dynamic> selectedMap,
    Map<String, dynamic> player,
    GameAccess access,
    int entryFee,
  ) => _exchange(
    send: () => _appSocket.emit(SocketEvents.createGame, {
      'selectedMap': selectedMap,
      'player': player,
      'access': access.wire,
      'entryFee': entryFee,
    }),
    settledBy: {
      SocketEvents.newGameCreated: (data) =>
          data is Map ? data.cast<String, dynamic>() : null,
    },
    failedBy: const [SocketEvents.error],
  );

  /// Asks for a seat in the started game [roomId]. Without [draft], someone
  /// coming back is seated as they were and anyone else is told to make a
  /// character first; with it, a newcomer is seated as that character.
  Future<DropInOutcome> dropIn(String roomId, {CharacterDraft? draft}) async {
    await _appSocket.connect();
    final player = draft == null
        ? null
        : _playerJson(draft, _newPlayerId(), isOrganizer: false);
    return _exchange<DropInOutcome>(
      send: () => _appSocket.emit(SocketEvents.dropIn, {
        'roomId': roomId,
        'player': player,
      }),
      settledBy: {
        SocketEvents.dropInAccepted: (data) {
          if (data is! Map || data['player'] is! Map) {
            throw const FormatException('dropInAccepted invalide');
          }
          return DropInOutcome(
            DropInSeat(
              game: GameStateSnapshot.fromJson(data['game']),
              playerId: '${(data['player'] as Map)['playerId']}',
              isTurnStarting: data['isTurnStarting'] == true,
            ),
          );
        },
        SocketEvents.dropInNeedsCharacter: (_) => const DropInOutcome(null),
      },
      failedBy: const [SocketEvents.error, SocketEvents.gameInaccessible],
    );
  }

  /// Sends a request and waits for the server's answer: the first
  /// [settledBy] event its function maps to a value (null = not ours yet,
  /// keep waiting; a throw fails the request), or the first [failedBy] event,
  /// which fails with the server's message.
  Future<T> _exchange<T>({
    required void Function() send,
    required Map<String, T? Function(dynamic data)> settledBy,
    required List<String> failedBy,
  }) async {
    final completer = Completer<T>();
    final onSettled = {
      for (final MapEntry(key: event, value: result) in settledBy.entries)
        event: (dynamic data) {
          if (completer.isCompleted) return;
          try {
            final value = result(data);
            if (value != null) completer.complete(value);
          } catch (error, stackTrace) {
            completer.completeError(error, stackTrace);
          }
        },
    };

    final onFailed = {
      for (final event in failedBy)
        event: (dynamic data) {
          if (completer.isCompleted) return;
          completer.completeError(
            GameRequestException(
              _errorCode(data, locked: event == SocketEvents.gameInaccessible),
              locked: event == SocketEvents.gameInaccessible,
            ),
          );
        },
    };

    Timer? timeout;
    void armTimeout(Duration duration) {
      timeout?.cancel();
      timeout = Timer(duration, () {
        if (!completer.isCompleted) {
          completer.completeError(
            const GameRequestException(GameRequestErrorCode.timeout),
          );
        }
      });
    }

    void onWarning(dynamic _) => armTimeout(const Duration(minutes: 5));
    _appSocket.on('blockedUsersWarning', onWarning);
    armTimeout(const Duration(seconds: 10));
    onSettled.forEach(_appSocket.on);
    onFailed.forEach(_appSocket.on);
    send();
    try {
      return await completer.future;
    } on TimeoutException {
      throw const GameRequestException(GameRequestErrorCode.timeout);
    } finally {
      timeout?.cancel();
      _appSocket.off('blockedUsersWarning', onWarning);
      onSettled.forEach(_appSocket.off);
      onFailed.forEach(_appSocket.off);
    }
  }

  static GameRequestErrorCode _errorCode(dynamic data, {required bool locked}) {
    if (locked) return GameRequestErrorCode.locked;
    final code = data is Map ? data['code']?.toString() : null;
    if (code == 'BLOCKED_ACCESS_DENIED') {
      return GameRequestErrorCode.blockedDenied;
    }
    if (code == 'ENTRY_CANCELLED') return GameRequestErrorCode.entryCancelled;
    if (code == 'FRIENDS_ONLY_ACCESS_DENIED') {
      return GameRequestErrorCode.accessDenied;
    }
    if (code == 'INSUFFICIENT_FUNDS') {
      return GameRequestErrorCode.insufficientFunds;
    }
    final message = (data is Map ? data['message'] : data)?.toString();
    return switch (message) {
      'AvatarNotFound' => GameRequestErrorCode.avatarTaken,
      'PlayerNotFound' => GameRequestErrorCode.playerNotFound,
      _ => GameRequestErrorCode.server,
    };
  }

  Map<String, dynamic> _playerJson(
    CharacterDraft draft,
    String playerId, {
    required bool isOrganizer,
  }) {
    return {
      'character': {
        // The server names the player after its account (3.5.1.9).
        'characterName': null,
        'avatarSelected': {
          'avatar': 'assets/images/avatar${draft.avatar}.webp',
          'isTaken': false,
        },
        'bonusPlus2': draft.bonus == AttributeBonus.life ? 'life' : 'speed',
        'diceBonus': draft.combat == CombatBonus.attack ? 'attack' : 'defense',
      },
      'isOrganizer': isOrganizer,
      'isActive': true,
      'socketId': '',
      'playerId': playerId,
      'nWins': 0,
      'nLifePoints': draft.life,
    };
  }

  String _newPlayerId() {
    final random = Random.secure().nextInt(1 << 32);
    return '${DateTime.now().microsecondsSinceEpoch}-$random';
  }

  void dispose() {
    _disposed = true;
    _handlers.forEach(_appSocket.off);
    _handlers.clear();
    _availableAvatars.close();
    _organizerDepartures.close();
    _gameLocks.close();
    _gameUnlocks.close();
    _deletedMaps.close();
    _client.close();
  }
}
