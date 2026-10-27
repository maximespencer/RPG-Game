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
      ..on(SocketEvents.gamesChanged, _handleInvalidation)
      ..on(SocketEvents.friendsChanged, _handleInvalidation);
    try {
      await _appSocket.connect();
      if (_controller.isClosed) return;
      _appSocket.emit(SocketEvents.getUnlockedGames);
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  void _handleInvalidation(dynamic _) =>
      _appSocket.emit(SocketEvents.getUnlockedGames);

  void _handleGames(dynamic data) {
    try {
      final rawGames = (data as List<dynamic>).cast<Map<String, dynamic>>();
      if (!_controller.isClosed) {
        // Started games only come with a free seat in a drop-in game.
        _controller.add(rawGames.map(AvailableGame.fromJson).toList());
      }
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  Future<void> dispose() async {
    _appSocket
      ..off(SocketEvents.unlockedGamesList, _handleGames)
      ..off(SocketEvents.gamesChanged, _handleInvalidation)
      ..off(SocketEvents.friendsChanged, _handleInvalidation);
    await _controller.close();
  }
}
