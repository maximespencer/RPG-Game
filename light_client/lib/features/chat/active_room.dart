import 'package:flutter/foundation.dart';

class ActiveRoomInfo {
  const ActiveRoomInfo({required this.roomId, required this.playerName});

  final String roomId;
  final String playerName;

  @override
  String toString() =>
      'ActiveRoomInfo(roomId: $roomId, playerName: $playerName)';
}

/// Mirrors heavy_client's `ActiveGameRoomService.roomId$`: lets the globally
/// mounted [ChatShell] know when a waiting room is active without threading
/// the room through every route.
class ActiveRoom {
  ActiveRoom._();

  static final instance = ActiveRoom._();

  final ValueNotifier<ActiveRoomInfo?> current = ValueNotifier(null);
}
