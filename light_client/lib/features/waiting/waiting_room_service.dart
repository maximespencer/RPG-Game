import 'dart:async';

import '../../shared/network/app_socket.dart';
import 'waiting_player.dart';

class WaitingRoomService {
  WaitingRoomService({AppSocket? appSocket})
    : _socket = appSocket ?? AppSocket.instance;

  final AppSocket _socket;
  final _players = StreamController<List<WaitingPlayer>>.broadcast();
  final _messages = StreamController<String>.broadcast();
  final _kickedPlayers = StreamController<String>.broadcast();
  final _organizerDepartures = StreamController<String>.broadcast();
  late final void Function(dynamic) _playersHandler;
  late final void Function(dynamic) _kickedHandler;
  late final void Function(dynamic) _organizerLeftHandler;
  late final void Function(dynamic) _errorHandler;
  bool _listening = false;

  Stream<List<WaitingPlayer>> get players => _players.stream;
  Stream<String> get messages => _messages.stream;
  Stream<String> get kickedPlayers => _kickedPlayers.stream;
  Stream<String> get organizerDepartures => _organizerDepartures.stream;

  Future<void> start(String roomId) async {
    await _socket.connect();
    if (!_listening) {
      _playersHandler = (dynamic data) {
        final values = data is List ? data : const [];
        _players.add(
          values
              .whereType<Map>()
              .map((value) => WaitingPlayer.fromJson(value.cast<String, dynamic>()))
              .toList(),
        );
      };
      _kickedHandler = (dynamic message) => _kickedPlayers.add(
        message?.toString() ?? 'Vous avez été expulsé de la partie.',
      );
      _organizerLeftHandler = (dynamic message) => _organizerDepartures.add(
        message?.toString() ?? 'L’organisateur a quitté la salle.',
      );
      _errorHandler = (dynamic error) {
        final message = error is Map ? error['message'] : error;
        _messages.add(message?.toString() ?? 'Erreur du serveur.');
      };
      _socket
        ..on('playersUpdated', _playersHandler)
        ..on('kickedPlayer', _kickedHandler)
        ..on('organizerLeft', _organizerLeftHandler)
        ..on('gameInaccessible', _errorHandler)
        ..on('error', _errorHandler);
      _listening = true;
    }
    _socket.emit('getPlayers', roomId);
  }

  void quit(String roomId) => _socket.emit('playerQuit', {'roomId': roomId});

  void kickPlayer(String roomId, String playerId) {
    if (playerId.isEmpty) return;
    _socket.emit('kickPlayer', {
      'roomId': roomId,
      'targetPlayerId': playerId,
    });
  }

  void dispose() {
    if (_listening) {
      _socket
        ..off('playersUpdated', _playersHandler)
        ..off('kickedPlayer', _kickedHandler)
        ..off('organizerLeft', _organizerLeftHandler)
        ..off('gameInaccessible', _errorHandler)
        ..off('error', _errorHandler);
    }
    _players.close();
    _messages.close();
    _kickedPlayers.close();
    _organizerDepartures.close();
  }
}
