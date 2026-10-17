import 'dart:async';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import 'waiting_player.dart';

/// Virtual player profiles, as `common/enums/profile-type.enum.ts` spells them.
/// Presentation and translated labels belong to the UI — see
/// virtual_player_dialog.dart's mapping to AppLocalizations.
enum BotProfile {
  aggressive('aggressive'),
  defensive('defensive');

  const BotProfile(this.wire);

  final String wire;
}

class WaitingRoomService {
  WaitingRoomService({AppSocket? appSocket})
    : _socket = appSocket ?? AppSocket.instance;

  final AppSocket _socket;
  final _players = StreamController<List<WaitingPlayer>>.broadcast();
  final _messages = StreamController<String>.broadcast();
  final _kickedPlayers = StreamController<String>.broadcast();
  final _organizerDepartures = StreamController<String>.broadcast();
  final _dropInDropOut = StreamController<bool>.broadcast();
  late final void Function(dynamic) _playersHandler;
  late final void Function(dynamic) _kickedHandler;
  late final void Function(dynamic) _organizerLeftHandler;
  late final void Function(dynamic) _errorHandler;
  late final void Function(dynamic) _dropInDropOutHandler;
  bool _listening = false;

  Stream<List<WaitingPlayer>> get players => _players.stream;
  Stream<String> get messages => _messages.stream;
  Stream<String> get kickedPlayers => _kickedPlayers.stream;
  Stream<String> get organizerDepartures => _organizerDepartures.stream;
  Stream<bool> get dropInDropOut => _dropInDropOut.stream;

  Future<void> start(String roomId) async {
    await _socket.connect();
    if (!_listening) {
      _playersHandler = (dynamic data) {
        final values = data is List ? data : const [];
        _players.add(
          values
              .whereType<Map>()
              .map(
                (value) =>
                    WaitingPlayer.fromJson(value.cast<String, dynamic>()),
              )
              .toList(),
        );
      };
      _kickedHandler = (dynamic message) => _kickedPlayers.add(
        message?.toString() ?? 'Vous avez été expulsé de la partie.',
      );
      _organizerLeftHandler = (dynamic message) => _organizerDepartures.add(
        message?.toString() ?? 'L’organisateur a quitté la salle.',
      );
      _dropInDropOutHandler = (dynamic enabled) =>
          _dropInDropOut.add(enabled == true);
      _errorHandler = (dynamic error) {
        final message = error is Map ? error['message'] : error;
        _messages.add(message?.toString() ?? 'Erreur du serveur.');
      };
      _socket
        ..on(SocketEvents.playersUpdated, _playersHandler)
        ..on(SocketEvents.kickedPlayer, _kickedHandler)
        ..on(SocketEvents.organizerLeft, _organizerLeftHandler)
        ..on(SocketEvents.dropInDropOutUpdated, _dropInDropOutHandler)
        ..on(SocketEvents.gameInaccessible, _errorHandler)
        ..on(SocketEvents.error, _errorHandler);
      _listening = true;
    }
    _socket.emit(SocketEvents.getPlayers, roomId);
  }

  void quit(String roomId) =>
      _socket.emit(SocketEvents.playerQuit, {'roomId': roomId});

  void kickPlayer(String roomId, String playerId) {
    if (playerId.isEmpty) return;
    _socket.emit(SocketEvents.kickPlayer, {
      'roomId': roomId,
      'targetPlayerId': playerId,
    });
  }

  // Only the organizer may add one; the server refuses anyone else.
  void addBot(String roomId, BotProfile profile) => _socket.emit(
    SocketEvents.joinBot,
    {'roomId': roomId, 'profile': profile.wire},
  );

  // Only the organizer may change it, and only before the start; the server
  // answers everyone in the room with dropInDropOutUpdated.
  void setDropInDropOut(String roomId, bool enabled) => _socket.emit(
    SocketEvents.setDropInDropOut,
    {'roomId': roomId, 'enabled': enabled},
  );

  void dispose() {
    if (_listening) {
      _socket
        ..off(SocketEvents.playersUpdated, _playersHandler)
        ..off(SocketEvents.kickedPlayer, _kickedHandler)
        ..off(SocketEvents.organizerLeft, _organizerLeftHandler)
        ..off(SocketEvents.dropInDropOutUpdated, _dropInDropOutHandler)
        ..off(SocketEvents.gameInaccessible, _errorHandler)
        ..off(SocketEvents.error, _errorHandler);
    }
    _players.close();
    _messages.close();
    _kickedPlayers.close();
    _organizerDepartures.close();
    _dropInDropOut.close();
  }
}
