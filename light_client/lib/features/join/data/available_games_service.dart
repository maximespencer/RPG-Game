import 'dart:async';

import '../../../shared/network/app_socket.dart';
import 'available_game.dart';

class AvailableGamesService {
  AvailableGamesService({AppSocket? appSocket})
    : _appSocket = appSocket ?? AppSocket.instance;

  static const _getGames = 'getUnlockedGames';
  static const _initialGames = 'UnlockedGamesList';
  static const _updatedGames = 'UnlockedGamesUpdated';

  final AppSocket _appSocket;
  final _controller = StreamController<List<AvailableGame>>.broadcast();

  Stream<List<AvailableGame>> get games => _controller.stream;

  Future<void> connect() async {
    _appSocket
      ..on(_initialGames, _handleGames)
      ..on(_updatedGames, _handleGames);
    try {
      await _appSocket.connect();
      if (_controller.isClosed) return;
      _appSocket.emit(_getGames);
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  void _handleGames(dynamic data) {
    try {
      final rawGames = (data as List<dynamic>).cast<Map<String, dynamic>>();
      if (!_controller.isClosed) {
        _controller.add(rawGames.map(AvailableGame.fromJson).toList());
      }
    } catch (error, stackTrace) {
      if (!_controller.isClosed) _controller.addError(error, stackTrace);
    }
  }

  Future<void> dispose() async {
    _appSocket
      ..off(_initialGames, _handleGames)
      ..off(_updatedGames, _handleGames)
      ..disconnect();
    await _controller.close();
  }
}
