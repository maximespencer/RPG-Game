import 'dart:async';

import '../../../shared/network/app_socket.dart';
import '../../../shared/network/socket_events.dart';
import 'available_game.dart';

class AvailableGamesService {
  AvailableGamesService({AppSocket? appSocket})
    : _appSocket = appSocket ?? AppSocket.instance;

  final AppSocket _appSocket;
  final _controller = StreamController<List<AvailableGame>>.broadcast();

  Stream<List<AvailableGame>> get games => _controller.stream;

  Future<void> connect() async {
    _appSocket
      ..on(SocketEvents.unlockedGamesList, _handleGames)
      ..on(SocketEvents.unlockedGamesUpdated, _handleGames);
    try {
      await _appSocket.connect();
      if (_controller.isClosed) return;
      _appSocket.emit(SocketEvents.getUnlockedGames);
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  void _handleGames(dynamic data) {
    try {
      final rawGames = (data as List<dynamic>).cast<Map<String, dynamic>>();
      if (!_controller.isClosed) {
        // Started drop-in games are listed too, but joining one goes straight
        // into the game, which this client cannot show yet.
        _controller.add(
          rawGames
              .map(AvailableGame.fromJson)
              .where((game) => !game.hasStarted)
              .toList(),
        );
      }
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  Future<void> dispose() async {
    _appSocket
      ..off(SocketEvents.unlockedGamesList, _handleGames)
      ..off(SocketEvents.unlockedGamesUpdated, _handleGames);
    await _controller.close();
  }
}
