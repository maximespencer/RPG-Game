import 'dart:io';

import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('gameplay event names stay aligned with common socket enums', () {
    final commonEvents = Directory('../common/enums/socket-events')
        .listSync()
        .whereType<File>()
        .map((file) => file.readAsStringSync())
        .join('\n');

    const lightEvents = {
      SocketEvents.startGame,
      SocketEvents.gameInitialization,
      SocketEvents.dropIn,
      SocketEvents.dropInAccepted,
      SocketEvents.dropInNeedsCharacter,
      SocketEvents.playersUpdated,
      SocketEvents.abandonGame,
      SocketEvents.gameTerminated,
      SocketEvents.boardUpdated,
      SocketEvents.gameOverCtf,
      SocketEvents.startTurn,
      SocketEvents.endTurn,
      SocketEvents.nextTurnCountdown,
      SocketEvents.timerTick,
      SocketEvents.timerEnd,
      SocketEvents.playerMoved,
      SocketEvents.moveIntent,
      SocketEvents.getMovementState,
      SocketEvents.movementState,
      SocketEvents.movementRejected,
      SocketEvents.currentPlayerMoved,
      SocketEvents.toggleDoor,
      SocketEvents.doorToggled,
      SocketEvents.startCombat,
      SocketEvents.makeChoice,
      SocketEvents.combatStarted,
      SocketEvents.combatRoundReport,
      SocketEvents.combatEnded,
      SocketEvents.gameOver,
      SocketEvents.sendStats,
    };

    for (final event in lightEvents) {
      expect(
        commonEvents,
        contains("'$event'"),
        reason: '$event doit rester identique au contrat common.',
      );
    }
  });
}
