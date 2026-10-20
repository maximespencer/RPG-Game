import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import 'data/game_models.dart';

enum TurnPhase { transition, active }

enum GameNotice { terminated, flagTransferFailed }

/// Mirrors server-confirmed game state. No movement, action, or combat rule is
/// evaluated here.
class GameSessionController extends ChangeNotifier {
  GameSessionController({
    required GameStateSnapshot initialGame,
    required this.playerId,
    AppSocket? socket,
    // Set when joining a game in progress (drop-in): the turn of the current
    // player is about to start (true) or already going on (false). The turn
    // events sent before then went to the room without this player.
    bool? isTurnStarting,
  }) : _socket = socket ?? AppSocket.instance,
       _board = initialGame.board,
       _players = initialGame.players,
       _currentPlayer = initialGame.currentPlayer,
       _nextPlayer = isTurnStarting == null ? null : initialGame.currentPlayer,
       _turnPhase = isTurnStarting == false && initialGame.currentPlayer != null
           ? TurnPhase.active
           : TurnPhase.transition,
       _isDebug = initialGame.isDebug,
       teams = initialGame.teams,
       roomId = initialGame.roomId,
       mode = initialGame.mode,
       boardSize = initialGame.boardSize;

  final AppSocket _socket;
  final String playerId;
  final String roomId;
  final GameMode mode;
  final int boardSize;
  final List<GameTeam> teams;
  final _handlers = <String, void Function(dynamic)>{};
  final _gameTerminations = StreamController<GameNotice>.broadcast();
  final _gameAbandons = StreamController<void>.broadcast();
  final _sanctuaryChoices = StreamController<Position>.broadcast();
  final _flagTransferRequests =
      StreamController<Map<String, dynamic>>.broadcast();
  final _flagTransferErrors = StreamController<GameNotice>.broadcast();
  final _combatEvents =
      StreamController<({String event, dynamic payload})>.broadcast();

  GameBoard _board;
  List<GamePlayer> _players;
  GamePlayer? _currentPlayer;
  GamePlayer? _nextPlayer;
  TurnPhase _turnPhase;
  int? _secondsRemaining;
  int _movesRemaining = 0;
  bool _movePending = false;
  bool _endTurnPending = false;
  bool _actionMode = false;
  bool _actionPending = false;
  int _actionsRemaining = 0;
  Set<String> _accessiblePositions = const {};
  Set<String> _actionablePositions = const {};
  String? _protocolError;
  bool _started = false;
  bool _isDebug;

  GameBoard get board => _board;
  List<GamePlayer> get players => List.unmodifiable(_players);
  GamePlayer? get currentPlayer => _currentPlayer;
  GamePlayer? get nextPlayer => _nextPlayer;
  TurnPhase get turnPhase => _turnPhase;
  int? get secondsRemaining => _secondsRemaining;
  int get movesRemaining => _movesRemaining;
  bool get movePending => _movePending;
  bool isAccessible(GameTile tile) =>
      _accessiblePositions.contains('${tile.position.x},${tile.position.y}');
  bool isActionable(GameTile tile) =>
      _actionablePositions.contains('${tile.position.x},${tile.position.y}');
  String? get protocolError => _protocolError;
  Stream<GameNotice> get gameTerminations => _gameTerminations.stream;
  Stream<void> get gameAbandons => _gameAbandons.stream;
  Stream<Position> get sanctuaryChoices => _sanctuaryChoices.stream;
  Stream<Map<String, dynamic>> get flagTransferRequests =>
      _flagTransferRequests.stream;
  Stream<GameNotice> get flagTransferErrors => _flagTransferErrors.stream;
  Stream<({String event, dynamic payload})> get combatEvents =>
      _combatEvents.stream;
  bool get actionMode => _actionMode;
  bool get actionPending => _actionPending;
  bool get isDebug => _isDebug;
  int get actionsRemaining => _actionsRemaining;
  bool get isMyTurn =>
      _turnPhase == TurnPhase.active && _currentPlayer?.playerId == playerId;
  GamePlayer? get me => _findPlayer(playerId);

  Future<void> start() async {
    if (_started) return;
    _started = true;
    // Register first, like the heavy client's persistent coordinator. During
    // the first navigation the server can emit turn events immediately after
    // gameInitialization, before a connect Future gets a chance to resume.
    _listen(SocketEvents.playersUpdated, _updatePlayers);
    _listen(SocketEvents.boardUpdated, _updateBoard);
    _listen(SocketEvents.debugMode, _updateDebugMode);
    _listen(SocketEvents.nextTurnCountdown, _beginTransition);
    _listen(SocketEvents.startTurn, (_) => _beginTurn());
    _listen(SocketEvents.timerTick, _updateTimer);
    _listen(SocketEvents.timerEnd, (_) => _handleTimerEnd());
    _listen(SocketEvents.currentPlayerMoved, _applyMovement);
    _listen(SocketEvents.movementState, _updateMovementState);
    _listen(SocketEvents.movementRejected, _rejectMovement);
    _listen(SocketEvents.gameTerminated, _handleGameTerminated);
    _listen(SocketEvents.abandonGame, (_) => _gameAbandons.add(null));
    _listen(SocketEvents.interactionResolved, _handleInteractionResolved);
    _listen(SocketEvents.interactionRejected, _handleInteractionRejected);
    _listen(SocketEvents.interactionState, _updateInteractionState);
    _listen(SocketEvents.doorToggled, _applyActionBoard);
    _listen(SocketEvents.boardedSpaceship, _applyActionBoard);
    _listen(SocketEvents.unboardedSpaceship, _applyActionBoard);
    _listen(SocketEvents.acceptSanctuaryAction, _applySanctuary);
    _listen(SocketEvents.requestedFlagTransfer, _handleFlagTransferRequest);
    _listen(SocketEvents.acceptFlagTransfer, (_) => _actionPending = false);
    _listen(SocketEvents.refuseFlagTransfer, _handleFlagTransferError);
    _listen(SocketEvents.invalidFlagTransfer, _handleFlagTransferError);
    for (final event in [
      SocketEvents.combatStarted,
      SocketEvents.combatRoundReport,
      SocketEvents.combatEnded,
      SocketEvents.newRound,
      SocketEvents.combatTimerTick,
      SocketEvents.gameOver,
      SocketEvents.gameOverCtf,
    ]) {
      _listen(
        event,
        (payload) => _combatEvents.add((event: event, payload: payload)),
      );
    }
    await _socket.connect();
  }

  void endTurn() {
    if (!isMyTurn || _endTurnPending) return;
    _endTurnPending = true;
    _socket.emit(SocketEvents.endTurn, roomId);
  }

  void abandonGame() =>
      _socket.emit(SocketEvents.abandonGame, {'roomId': roomId});

  void toggleDebugMode() {
    if (me?.isOrganizer != true) return;
    _isDebug = !_isDebug;
    _socket.emit(SocketEvents.debugMode, {
      'roomId': roomId,
      'newState': _isDebug,
    });
    if (isMyTurn) {
      _socket.emit(SocketEvents.getMovementState, roomId);
    }
    notifyListeners();
  }

  void requestDebugJump(GameTile tile) {
    if (!isDebug || !isMyTurn || _movePending) return;
    final hasSanctuary = tile.items.any(
      (item) =>
          item.type == 'FightSanctuary' || item.type == 'HealingSanctuary',
    );
    if (tile.player != null ||
        tile.type == TileType.wall ||
        tile.type == TileType.closedDoor ||
        hasSanctuary) {
      return;
    }
    _movePending = true;
    _socket.emit(SocketEvents.playerMoved, {
      'roomId': roomId,
      'newPosition': {'x': tile.position.x, 'y': tile.position.y},
      'moveType': 'debugJump',
    });
    notifyListeners();
  }

  void requestMove({required int x, required int y}) {
    if (!isMyTurn || isDebug || _movePending) return;
    _movePending = true;
    _protocolError = null;
    notifyListeners();
    _socket.emit(SocketEvents.moveIntent, {
      'roomId': roomId,
      'direction': {'x': x, 'y': y},
    });
  }

  void toggleActionMode() {
    if (!isMyTurn || _actionsRemaining <= 0 || _actionPending) return;
    _actionMode = !_actionMode;
    if (_actionMode) {
      _socket.emit(SocketEvents.getInteractionState, roomId);
    } else {
      _actionablePositions = const {};
    }
    notifyListeners();
  }

  void requestInteraction(GameTile tile, {String? sanctuaryMode}) {
    if (!isMyTurn || !_actionMode || _actionPending || _actionsRemaining <= 0) {
      return;
    }
    _actionPending = true;
    _protocolError = null;
    _socket.emit(SocketEvents.interactionIntent, {
      'roomId': roomId,
      'targetPosition': {'x': tile.position.x, 'y': tile.position.y},
      'sanctuaryMode': ?sanctuaryMode,
    });
    notifyListeners();
  }

  void _listen(String event, void Function(dynamic) handler) {
    _handlers[event] = handler;
    _socket.on(event, handler);
  }

  void _updatePlayers(dynamic payload) {
    try {
      if (payload is! List) {
        throw const FormatException('playersUpdated invalide');
      }
      _players = payload.map(GamePlayer.fromJson).toList(growable: false);
      _replacePlayerReferences();
      _clearError();
      notifyListeners();
    } on FormatException catch (error) {
      _setError(error.message);
    }
  }

  void _updateBoard(dynamic payload) {
    try {
      _board = GameBoard.fromJson(payload);
      _clearError();
      notifyListeners();
    } on FormatException catch (error) {
      _setError(error.message);
    }
  }

  void _updateDebugMode(dynamic payload) {
    if (payload is! Map || payload['newState'] is! bool) return;
    _isDebug = payload['newState'] as bool;
    if (isMyTurn) {
      _socket.emit(SocketEvents.getMovementState, roomId);
    }
    notifyListeners();
  }

  void _beginTransition(dynamic payload) {
    try {
      if (payload is! Map || payload['nextPlayer'] == null) {
        throw const FormatException('nextTurnCountdown invalide');
      }
      _nextPlayer = GamePlayer.fromJson(payload['nextPlayer']);
      _turnPhase = TurnPhase.transition;
      _movesRemaining = 0;
      _actionsRemaining = 0;
      _actionMode = false;
      _actionPending = false;
      _endTurnPending = false;
      _accessiblePositions = const {};
      _actionablePositions = const {};
      _clearError();
      notifyListeners();
    } on FormatException catch (error) {
      _setError(error.message);
    }
  }

  void _beginTurn() {
    if (_nextPlayer != null) _currentPlayer = _nextPlayer;
    _turnPhase = TurnPhase.active;
    _endTurnPending = false;
    _actionsRemaining = isMyTurn ? 1 : 0;
    _actionMode = false;
    _actionablePositions = const {};
    _actionPending = false;
    if (isMyTurn) _socket.emit(SocketEvents.getMovementState, roomId);
    notifyListeners();
  }

  void _updateTimer(dynamic payload) {
    final value = payload is Map ? payload['remaining'] : null;
    final remaining = value is num ? value.toInt() : int.tryParse('$value');
    if (remaining == null) {
      _setError('timerTick invalide');
      return;
    }
    _secondsRemaining = remaining;
    _clearError();
    notifyListeners();
  }

  void _handleTimerEnd() {
    if (isMyTurn) endTurn();
  }

  void _applyMovement(dynamic payload) {
    try {
      if (payload is! Map || payload['roomId']?.toString() != roomId) return;
      if (payload['board'] == null) {
        throw const FormatException('currPlayerMoved invalide');
      }
      _board = GameBoard.fromJson(payload['board']);
      _movePending = false;
      _clearError();
      notifyListeners();
      if (isDebug && isMyTurn) {
        _socket.emit(SocketEvents.getMovementState, roomId);
      }
    } on FormatException catch (error) {
      _movePending = false;
      _setError(error.message);
    }
  }

  void _updateMovementState(dynamic payload) {
    if (payload is! Map || payload['roomId']?.toString() != roomId) return;
    final value = payload['movesRemaining'];
    final statePlayerId = payload['playerId']?.toString();
    final remaining = value is num ? value.toInt() : int.tryParse('$value');
    if (remaining == null) {
      _setError('movementState invalide');
      return;
    }
    if (payload['board'] != null) {
      try {
        _board = GameBoard.fromJson(payload['board']);
      } on FormatException catch (error) {
        _setError(error.message);
        return;
      }
    }
    _movesRemaining = statePlayerId == playerId ? remaining : 0;
    final positions = payload['accessiblePositions'];
    _accessiblePositions = statePlayerId == playerId && positions is List
        ? positions.whereType<Map>().map((position) {
            return '${position['x']},${position['y']}';
          }).toSet()
        : const {};
    _movePending = false;
    notifyListeners();
    // Reachability and movement points are computed by the server. The light
    // client only reacts to that authoritative result; it does not duplicate
    // pathfinding or tile-cost rules.
    if (positions is List) _maybeEndTurn();
  }

  void _handleGameTerminated(dynamic payload) {
    _gameTerminations.add(GameNotice.terminated);
  }

  void _handleInteractionResolved(dynamic payload) {
    if (payload is! Map) {
      return _handleInteractionRejected('invalidInteractionResponse');
    }
    final kind = payload['kind']?.toString();
    if (kind == 'sanctuaryChoice') {
      final position = payload['targetPosition'];
      if (position != null) _sanctuaryChoices.add(Position.fromJson(position));
      _actionPending = false;
      notifyListeners();
      return;
    }
    final remaining = payload['actionsRemaining'];
    _actionsRemaining = remaining is num
        ? remaining.toInt()
        : _actionsRemaining;
    _actionPending = false;
    _actionMode = false;
    _actionablePositions = const {};
    notifyListeners();
    if (isMyTurn) _socket.emit(SocketEvents.getMovementState, roomId);
  }

  void _maybeEndTurn() {
    if (!isDebug &&
        isMyTurn &&
        !_endTurnPending &&
        _actionsRemaining <= 0 &&
        (_movesRemaining <= 0 || _accessiblePositions.isEmpty)) {
      endTurn();
    }
  }

  void _handleInteractionRejected(dynamic payload) {
    _actionPending = false;
    notifyListeners();
  }

  void _handleFlagTransferError(dynamic payload) {
    _actionPending = false;
    _flagTransferErrors.add(GameNotice.flagTransferFailed);
    notifyListeners();
  }

  void _updateInteractionState(dynamic payload) {
    final positions = payload is Map ? payload['actionablePositions'] : null;
    _actionablePositions = positions is List
        ? positions
              .whereType<Map>()
              .map((position) => '${position['x']},${position['y']}')
              .toSet()
        : const {};
    notifyListeners();
  }

  void _applyActionBoard(dynamic payload) {
    final board = payload is Map
        ? (payload['updatedBoard'] ?? payload['board'])
        : null;
    if (board == null) return;
    _board = GameBoard.fromJson(board);
    final boardPlayers = <String, GamePlayer>{};
    for (final tile in _board.tiles) {
      final player = tile.player;
      if (player != null) boardPlayers[player.playerId] = player;
    }
    if (boardPlayers.isNotEmpty) {
      _players = _players
          .map((player) => boardPlayers[player.playerId] ?? player)
          .toList(growable: false);
      _replacePlayerReferences();
    }
    notifyListeners();
  }

  void _applySanctuary(dynamic payload) {
    if (payload is! Map || payload['currPlayer'] == null) return;
    final updated = GamePlayer.fromJson(payload['currPlayer']);
    _players = _players
        .map((player) => player.playerId == updated.playerId ? updated : player)
        .toList();
    _replacePlayerReferences();
    notifyListeners();
  }

  void _handleFlagTransferRequest(dynamic payload) {
    if (payload is Map) {
      _flagTransferRequests.add(payload.cast<String, dynamic>());
    }
  }

  void respondFlagTransfer(Map<String, dynamic> request, bool accepted) {
    _socket.emit(SocketEvents.respondFlagTransfer, {
      'roomId': roomId,
      'isGiving': request['isGiving'] == true,
      'currPlayerName': request['currPlayerName'],
      'targetPlayerName': request['targetPlayerName'],
      'isAccepted': accepted,
    });
  }

  void makeCombatChoice(String combatRoomId, String playerName, String choice) {
    _socket.emit(SocketEvents.makeChoice, {
      'combatRoomId': combatRoomId,
      'playerName': playerName,
      'choice': choice,
    });
  }

  /// Applies the board and players sent by the authoritative combat result.
  void applyCombatResult(Map<dynamic, dynamic> payload) {
    try {
      if (payload['board'] != null) {
        _board = GameBoard.fromJson(payload['board']);
      }
      if (payload['players'] is List) {
        _players = (payload['players'] as List)
            .map(GamePlayer.fromJson)
            .toList(growable: false);
        _replacePlayerReferences();
      }
      _clearError();
      notifyListeners();
    } on FormatException catch (error) {
      _setError(error.message);
    }
  }

  /// Mirrors the heavy client's post-combat turn flow.
  void finishCombat(String? winnerName) {
    final currentName = _currentPlayer?.character.name;
    if (winnerName != null && winnerName == currentName) {
      _socket.emit(SocketEvents.popupClose, roomId);
    } else if (isMyTurn) {
      endTurn();
    }
  }

  void _rejectMovement(dynamic payload) {
    _movePending = false;
    final message = payload is Map ? payload['message'] : payload;
    _setError(message?.toString() ?? 'movementRejected');
  }

  void _replacePlayerReferences() {
    final currentId = _currentPlayer?.playerId;
    final nextId = _nextPlayer?.playerId;
    if (currentId != null) _currentPlayer = _findPlayer(currentId);
    if (nextId != null) _nextPlayer = _findPlayer(nextId);
  }

  GamePlayer? _findPlayer(String id) {
    for (final player in _players) {
      if (player.playerId == id) return player;
    }
    return null;
  }

  void _setError(String message) {
    _protocolError = message;
    notifyListeners();
  }

  void _clearError() => _protocolError = null;

  @override
  void dispose() {
    for (final entry in _handlers.entries) {
      _socket.off(entry.key, entry.value);
    }
    _handlers.clear();
    _gameTerminations.close();
    _gameAbandons.close();
    _sanctuaryChoices.close();
    _flagTransferRequests.close();
    _flagTransferErrors.close();
    _combatEvents.close();
    super.dispose();
  }
}
