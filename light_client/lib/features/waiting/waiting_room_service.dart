import 'dart:async';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../game/data/game_models.dart';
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

enum WaitingRoomMessageCode { serverError, invalidGameInitialization }

class WaitingRoomMessage {
  const WaitingRoomMessage(this.code, {this.details});

  final WaitingRoomMessageCode code;
  final String? details;
}

class WaitingRoomService {
  WaitingRoomService({AppSocket? appSocket})
    : _socket = appSocket ?? AppSocket.instance;

  final AppSocket _socket;
  AppSocket get socket => _socket;
  final _players = StreamController<List<WaitingPlayer>>.broadcast();
  final _messages = StreamController<WaitingRoomMessage>.broadcast();
  final _kickedPlayers = StreamController<void>.broadcast();
  final _organizerDepartures = StreamController<void>.broadcast();
  final _gameInitializations = StreamController<GameStateSnapshot>.broadcast();
  final _dropInDropOut = StreamController<bool>.broadcast();
  late final void Function(dynamic) _playersHandler;
  late final void Function(dynamic) _kickedHandler;
  late final void Function(dynamic) _organizerLeftHandler;
  late final void Function(dynamic) _errorHandler;
  late final void Function(dynamic) _dropInDropOutHandler;
  late final void Function(dynamic) _gameInitializationHandler;
  bool _listening = false;

  Stream<List<WaitingPlayer>> get players => _players.stream;
  Stream<WaitingRoomMessage> get messages => _messages.stream;
  Stream<void> get kickedPlayers => _kickedPlayers.stream;
  Stream<void> get organizerDepartures => _organizerDepartures.stream;
  Stream<bool> get dropInDropOut => _dropInDropOut.stream;
  Stream<GameStateSnapshot> get gameInitializations =>
      _gameInitializations.stream;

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
      _kickedHandler = (_) => _kickedPlayers.add(null);
      _organizerLeftHandler = (_) => _organizerDepartures.add(null);
      _errorHandler = (_) => _messages.add(
        const WaitingRoomMessage(WaitingRoomMessageCode.serverError),
      );
      _dropInDropOutHandler = (dynamic enabled) =>
          _dropInDropOut.add(enabled == true);
      _gameInitializationHandler = (dynamic payload) {
        try {
          _gameInitializations.add(
            GameStateSnapshot.fromInitializationEvent(payload),
          );
        } on FormatException catch (error) {
          _messages.add(
            WaitingRoomMessage(
              WaitingRoomMessageCode.invalidGameInitialization,
              details: error.message,
            ),
          );
        }
      };
      _socket
        ..on(SocketEvents.playersUpdated, _playersHandler)
        ..on(SocketEvents.kickedPlayer, _kickedHandler)
        ..on(SocketEvents.organizerLeft, _organizerLeftHandler)
        ..on(SocketEvents.dropInDropOutUpdated, _dropInDropOutHandler)
        // No gameInaccessible here: the server sends it to the whole room when
        // the game starts (it is meant for players still picking a character),
        // so it is no error for a player already in the waiting room.
        ..on(SocketEvents.gameInitialization, _gameInitializationHandler)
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

  void startGame(String roomId) {
    if (roomId.isEmpty) return;
    _socket.emit(SocketEvents.startGame, roomId);
  }

  void dispose() {
    if (_listening) {
      _socket
        ..off(SocketEvents.playersUpdated, _playersHandler)
        ..off(SocketEvents.kickedPlayer, _kickedHandler)
        ..off(SocketEvents.organizerLeft, _organizerLeftHandler)
        ..off(SocketEvents.dropInDropOutUpdated, _dropInDropOutHandler)
        ..off(SocketEvents.gameInitialization, _gameInitializationHandler)
        ..off(SocketEvents.error, _errorHandler);
    }
    _players.close();
    _messages.close();
    _kickedPlayers.close();
    _organizerDepartures.close();
    _dropInDropOut.close();
    _gameInitializations.close();
  }
}
