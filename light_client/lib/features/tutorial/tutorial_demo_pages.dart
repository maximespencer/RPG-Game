import 'package:flutter/material.dart';

import '../auth/auth_scope.dart';
import '../character/character_form_page.dart';
import '../character/character_game_service.dart';
import '../game/data/game_models.dart';
import '../waiting/waiting_player.dart';
import '../waiting/waiting_room_page.dart';
import '../waiting/waiting_room_service.dart';

// The game steps (SRS 3.10.1.8) show the real character form and waiting
// room, fed by services that never reach the server: walking through them
// creates, joins or leaves no game. The overlay swallows every tap anyway.

/// The character form of a game being created, as its organizer sees it.
/// The map is a placeholder: nothing is saved.
Widget tutorialCharacterForm() => CharacterFormPage(
  mapId: 'tutorial',
  maxPlayers: 4,
  gameMode: GameMode.classic.wireValue,
  gameService: TutorialCharacterGameService(),
);

class TutorialCharacterGameService extends CharacterGameService {
  TutorialCharacterGameService({super.appSocket});

  @override
  Future<void> watch() async {}

  @override
  Future<void> prepareJoin(String roomId) async {}
}

/// The player's own waiting room, as its organizer: them and a virtual
/// player, enough to light up the start button.
class TutorialWaitingRoom extends StatefulWidget {
  const TutorialWaitingRoom({super.key});

  @override
  State<TutorialWaitingRoom> createState() => _TutorialWaitingRoomState();
}

class _TutorialWaitingRoomState extends State<TutorialWaitingRoom> {
  static const _roomId = 'tutorial';
  static const _playerId = 'tutorial-me';

  // Built once, on the first build: the page keeps the first service and
  // disposes it itself.
  late final GameSession _session;
  late final TutorialWaitingRoomService _service;
  bool _initialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_initialized) return;
    _initialized = true;
    final user = AuthScope.of(context).user;
    final username = user?.username ?? '';
    _session = GameSession(
      roomId: _roomId,
      maxPlayers: 4,
      playerId: _playerId,
      playerName: username,
      isOrganizer: true,
      gameMode: GameMode.classic.wireValue,
    );
    _service = TutorialWaitingRoomService([
      WaitingPlayer(
        playerId: _playerId,
        socketId: '',
        name: username,
        avatarPath: 'assets/avatars/avatar1.webp',
        isOrganizer: true,
        accountAvatar: user?.customAvatarUrl ?? user?.avatar,
        accountNameColor: user?.nameColor,
      ),
      const WaitingPlayer(
        playerId: 'tutorial-bot',
        socketId: '',
        name: 'Orion',
        avatarPath: 'assets/avatars/avatar5.webp',
        isOrganizer: false,
      ),
    ]);
  }

  @override
  Widget build(BuildContext context) =>
      WaitingRoomPage(session: _session, service: _service, preview: true);
}

/// Shows [demoPlayers] and sends nothing.
class TutorialWaitingRoomService extends WaitingRoomService {
  TutorialWaitingRoomService(this.demoPlayers, {super.appSocket});

  final List<WaitingPlayer> demoPlayers;

  @override
  Stream<List<WaitingPlayer>> get players => Stream.value(demoPlayers);

  @override
  Future<void> start(String roomId) async {}

  @override
  void quit(String roomId) {}

  @override
  void kickPlayer(String roomId, String playerId) {}

  @override
  void addBot(String roomId, BotProfile profile) {}

  @override
  void setDropInDropOut(String roomId, bool enabled) {}

  @override
  void startGame(String roomId) {}
}
