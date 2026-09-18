import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import '../../shared/config/server_config.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import 'character_draft.dart';

class GameSession {
  const GameSession({
    required this.roomId,
    required this.maxPlayers,
    required this.playerId,
    required this.playerName,
    required this.isOrganizer,
  });

  final String roomId;
  final int maxPlayers;
  final String playerId;
  final String playerName;
  final bool isOrganizer;
}

class CharacterGameService {
  CharacterGameService({AppSocket? appSocket, http.Client? client})
    : _appSocket = appSocket ?? AppSocket.instance,
      _client = client ?? http.Client();

  final AppSocket _appSocket;
  final http.Client _client;
  final _availableAvatars = StreamController<List<int>>.broadcast();
  void Function(dynamic)? _avatarsHandler;

  Stream<List<int>> get availableAvatars => _availableAvatars.stream;

  Future<void> prepareJoin(String roomId) async {
    await _appSocket.connect();
    _avatarsHandler = (dynamic data) {
      if (_availableAvatars.isClosed || data is! List) return;
      final available = <int>[];
      for (final value in data.whereType<Map>()) {
        if (value['isTaken'] == true) continue;
        final path = value['avatar']?.toString() ?? '';
        final match = RegExp(r'avatar(\d+)\.webp$').firstMatch(path);
        final avatar = int.tryParse(match?.group(1) ?? '');
        if (avatar != null) available.add(avatar);
      }
      _availableAvatars.add(available);
    };
    _appSocket
      ..on(SocketEvents.availableAvatarsList, _avatarsHandler!)
      ..on(SocketEvents.availableAvatarsUpdated, _avatarsHandler!)
      ..emit(SocketEvents.joinRoom, roomId)
      ..emit(SocketEvents.getAvailableAvatars, roomId);
  }

  Future<GameSession> save({
    required CharacterDraft draft,
    String? mapId,
    String? roomId,
    int? maxPlayers,
  }) async {
    await _appSocket.connect();
    final playerId = _newPlayerId();
    final player = _playerJson(draft, playerId, isOrganizer: roomId == null);

    if (roomId != null) {
      _appSocket.emit(SocketEvents.joinGame, {
        'roomId': roomId,
        'player': player,
      });
      return GameSession(
        roomId: roomId,
        maxPlayers: maxPlayers ?? 0,
        playerId: playerId,
        playerName: draft.name,
        isOrganizer: false,
      );
    }

    if (mapId == null) throw StateError('Carte introuvable');
    final selectedMap = await _fetchMap(mapId);
    final game = await _createGame(selectedMap, player);
    return GameSession(
      roomId: game['roomId'] as String,
      maxPlayers: int.parse(game['maxPlayers'].toString()),
      playerId: playerId,
      playerName: draft.name,
      isOrganizer: true,
    );
  }

  Future<Map<String, dynamic>> _fetchMap(String mapId) async {
    final response = await _client
        .get(Uri.parse('$serverUrl/api/maps/$mapId'))
        .timeout(const Duration(seconds: 10));
    if (response.statusCode != 200) throw StateError('Carte introuvable');
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> _createGame(
    Map<String, dynamic> selectedMap,
    Map<String, dynamic> player,
  ) async {
    final completer = Completer<Map<String, dynamic>>();

    void onCreated(dynamic data) {
      if (!completer.isCompleted) {
        completer.complete((data as Map).cast<String, dynamic>());
      }
    }

    void onError(dynamic error) {
      if (!completer.isCompleted) completer.completeError(error);
    }

    _appSocket
      ..on(SocketEvents.newGameCreated, onCreated)
      ..on(SocketEvents.error, onError)
      ..emit(SocketEvents.createGame, {
        'selectedMap': selectedMap,
        'player': player,
      });

    try {
      return await completer.future.timeout(const Duration(seconds: 10));
    } finally {
      _appSocket
        ..off(SocketEvents.newGameCreated, onCreated)
        ..off(SocketEvents.error, onError);
    }
  }

  Map<String, dynamic> _playerJson(
    CharacterDraft draft,
    String playerId, {
    required bool isOrganizer,
  }) {
    return {
      'character': {
        'characterName': draft.name.trim(),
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
    final handler = _avatarsHandler;
    if (handler != null) {
      _appSocket
        ..off(SocketEvents.availableAvatarsList, handler)
        ..off(SocketEvents.availableAvatarsUpdated, handler);
    }
    _availableAvatars.close();
    _client.close();
  }
}
