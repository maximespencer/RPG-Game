import 'dart:async';

import 'package:flutter/material.dart';

import '../../shared/network/app_socket.dart';
import '../character/character_game_service.dart';
import 'game_page.dart';
import 'game_session_controller.dart';

/// The game screen of a started game the server just seated this player in
/// (drop-in), picking the turn up where it is.
Route<void> gameInProgressRoute(DropInSeat seat, {AppSocket? socket}) {
  // Listening starts now, like from the waiting room: the next turn events
  // can come before the page is built.
  final controller = GameSessionController(
    initialGame: seat.game,
    playerId: seat.playerId,
    socket: socket,
    isTurnStarting: seat.isTurnStarting,
  );
  unawaited(controller.start());
  return MaterialPageRoute<void>(
    builder: (_) => GamePage(
      game: seat.game,
      playerId: seat.playerId,
      socket: socket,
      controller: controller,
    ),
  );
}
