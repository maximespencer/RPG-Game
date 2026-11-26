import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../../shared/widgets/player_avatar_stack.dart';
import '../../shared/widgets/space_background.dart';
import '../chat/active_room.dart';
import '../chat/chat_anchor.dart';
import '../home/home_page.dart';
import '../stats/stats_page.dart';
import '../wallet/wallet_api.dart';
import '../wallet/wallet_balance.dart';
import '../wallet/wallet_scope.dart';
import 'data/game_models.dart';
import 'game_session_controller.dart';
import 'shake_detector.dart';
import '../boutique/name_effect_text.dart';

const _purple = Color(0xFF7900BF);
const _blue = Color(0xFF4867E8);
const _currentPlayer = Color(0xFFFFD900);
const _myPlayerMarker = Color(0xFF39FF14);
const _gamePanelBackground = Color(0x99141428);
const _gamePanelBorder = Color(0x66636463);

class GamePage extends StatefulWidget {
  const GamePage({
    required this.game,
    required this.playerId,
    this.socket,
    this.controller,
    super.key,
  });

  final GameStateSnapshot game;
  final String playerId;
  final AppSocket? socket;
  final GameSessionController? controller;

  @override
  State<GamePage> createState() => _GamePageState();
}

class _GamePageState extends State<GamePage> {
  late final GameSessionController _controller;
  final _subscriptions = <StreamSubscription<dynamic>>[];
  bool _leavingGame = false;
  bool _goingToStats = false;
  Map<String, dynamic>? _combat;
  bool _spectatingCombat = false;
  String? _gameWinner;
  int? _combatSeconds;
  bool _combatChoiceSubmitted = false;
  bool _combatActionsDisabled = false;
  String? _selectedCombatChoice;
  final _combatLog = <String>[];
  String? _combatResultMessage;
  Timer? _combatResultTimer;
  late final ShakeDetector _debugShakeDetector;
  Timer? _debugShakeResetTimer;
  int _horizontalShakeCount = 0;

  TextStyle get _pixel => GoogleFonts.pixelifySans(
    color: AppPalette.of(context).onBackground,
    fontWeight: FontWeight.w700,
  );

  @override
  void initState() {
    super.initState();
    _controller =
        widget.controller ??
        GameSessionController(
          initialGame: widget.game,
          playerId: widget.playerId,
          socket: widget.socket,
        );
    final player = _controller.me;
    _debugShakeDetector = ShakeDetector()..start(_handleDebugShake);
    ActiveRoom.instance.current.value = ActiveRoomInfo(
      roomId: widget.game.roomId,
      playerName: player?.character.name ?? '',
    );
    _subscriptions
      ..add(_controller.gameTerminations.listen(_handleGameTerminated))
      ..add(_controller.gameAbandons.listen((_) => _returnHome()))
      ..add(_controller.flagTransferRequests.listen(_answerFlagTransfer))
      ..add(_controller.flagTransferErrors.listen(_showFlagTransferError))
      ..add(_controller.combatEvents.listen(_handleCombatEvent));
    unawaited(_controller.start());
  }

  @override
  void dispose() {
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _combatResultTimer?.cancel();
    _debugShakeResetTimer?.cancel();
    _debugShakeDetector.stop();
    _controller.dispose();
    if (!_goingToStats) ActiveRoom.instance.current.value = null;
    super.dispose();
  }

  void _handleDebugShake(ShakeDirection direction) {
    if (direction != ShakeDirection.horizontal ||
        _controller.me?.isOrganizer != true) {
      return;
    }
    _horizontalShakeCount++;
    _debugShakeResetTimer?.cancel();
    _debugShakeResetTimer = Timer(const Duration(seconds: 5), () {
      _horizontalShakeCount = 0;
    });
    if (_horizontalShakeCount < 3) return;
    _horizontalShakeCount = 0;
    _debugShakeResetTimer?.cancel();
    _controller.toggleDebugMode();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _controller,
    builder: (context, _) => Scaffold(
      // The global chat drawer handles the keyboard inset itself. Keep the
      // board and game panels at their full height while composing a message.
      resizeToAvoidBottomInset: false,
      backgroundColor: AppPalette.of(context).background,
      body: Stack(
        children: [
          SpaceBackground(
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(6),
                child: Column(
                  children: [
                    _header(),
                    const SizedBox(height: 6),
                    Expanded(child: _desktopGameLayout()),
                  ],
                ),
              ),
            ),
          ),
          if (_controller.actionPending) _waitingOverlay(),
          if (_combat != null) _combatOverlay(),
          if (_combatResultMessage case final result?) _combatResult(result),
        ],
      ),
    ),
  );

  void _handleCombatEvent(({String event, dynamic payload}) message) {
    if (!mounted) return;
    final l10n = AppLocalizations.of(context);
    final payload = message.payload;
    if (!_combatEventBelongsToCurrentRoom(message.event, payload)) return;
    switch (message.event) {
      case SocketEvents.combatStarted:
        if (!_isMyCombat(payload)) {
          setState(() => _spectatingCombat = true);
          return;
        }
        setState(() {
          _combat = _asMap(payload);
          _combatChoiceSubmitted = false;
          _combatActionsDisabled = false;
          _selectedCombatChoice = null;
          _combatLog
            ..clear()
            ..add(
              l10n.gameCombatChallenge(
                _combatPlayerName(_combat!['attacker']) ?? '',
                _combatPlayerName(_combat!['defender']) ?? '',
              ),
            );
        });
      case SocketEvents.combatRoundReport:
        if (payload is! Map || !_isMyCombat(payload['combat'])) return;
        final report = _asMap(payload['report']);
        setState(() {
          _combat = _asMap(payload['combat']);
          _combatChoiceSubmitted = false;
          _combatActionsDisabled = false;
          _selectedCombatChoice = null;
          _combatLog.add(
            l10n.gameCombatDamage(
              '${report['attackerName']}',
              report['damageToDefender'],
              '${report['defenderName']}',
            ),
          );
          _combatLog.add(
            l10n.gameCombatDamage(
              '${report['defenderName']}',
              report['damageToAttacker'],
              '${report['attackerName']}',
            ),
          );
        });
      case SocketEvents.newRound:
        if (!_isMyCombat(payload)) return;
        setState(() {
          _combat = _asMap(payload);
          _combatChoiceSubmitted = false;
          _combatActionsDisabled = false;
          _selectedCombatChoice = null;
          _combatLog
            ..add('------------------------------------------')
            ..add(l10n.gameChoosePosture);
        });
      case SocketEvents.combatTimerTick:
        if (_combat == null || payload is! Map) return;
        setState(() {
          _combatSeconds = (payload['remaining'] as num?)?.toInt();
          if ((_combatSeconds ?? 0) <= 0) {
            _combatActionsDisabled = true;
            _combatChoiceSubmitted = true;
          }
        });
      case SocketEvents.combatEnded:
        if (payload is! Map) return;
        _controller.applyCombatResult(payload);
        if (!_isMyCombat(payload['combat'])) {
          setState(() => _spectatingCombat = false);
          return;
        }
        final winner = payload['winner'];
        final winnerName = winner is Map
            ? _asMap(winner['character'])['characterName']?.toString()
            : null;
        // The result notification replaces the combat interface; they must
        // never remain visible at the same time.
        setState(() => _combat = null);
        _showCombatResult(winnerName);
      case SocketEvents.gameOver:
        final gameOverPayload = payload is Map
            ? _asMap(payload)
            : <String, dynamic>{};
        final gameWinner = gameOverPayload['winner']?.toString() ?? '';
        setState(() {
          _gameWinner = gameWinner;
          _combatLog
            ..add(l10n.gameOverLogTitle)
            ..add(l10n.gameClassicWinnerLog(gameWinner));
        });
        Future<void>.delayed(const Duration(seconds: 3), () {
          if (!mounted) return;
          setState(() => _combat = null);
          unawaited(_handleGameOver(payload, isCtf: false));
        });
      case SocketEvents.gameOverCtf:
        setState(() => _combat = null);
        unawaited(_handleGameOver(payload, isCtf: true));
    }
  }

  bool _combatEventBelongsToCurrentRoom(String event, dynamic payload) {
    if (event == SocketEvents.gameOverCtf) return true;
    if (payload is! Map) return false;
    final map = _asMap(payload);
    String? eventRoomId = map['roomId']?.toString();
    if (eventRoomId == null && map['combat'] is Map) {
      eventRoomId = _asMap(map['combat'])['roomId']?.toString();
    }
    return eventRoomId == _controller.roomId;
  }

  bool _isMyCombat(dynamic value) {
    if (value is! Map) return false;
    final combat = _asMap(value);
    final attacker = _combatPlayerName(combat['attacker']);
    final defender = _combatPlayerName(combat['defender']);
    final mine = _controller.me?.character.name;
    return mine != null && (attacker == mine || defender == mine);
  }

  String? _combatPlayerName(dynamic value) {
    if (value is! Map) return null;
    final player = _asMap(value['player']);
    return _asMap(player['character'])['characterName']?.toString();
  }

  Future<void> _handleGameOver(dynamic payload, {required bool isCtf}) async {
    if (_leavingGame || !mounted) return;
    final map = payload is Map ? _asMap(payload) : <String, dynamic>{};
    // gameOver wraps its winner ({winner: name}); gameOverCTF sends the winning player itself.
    final rawWinner = isCtf ? (map.isEmpty ? null : map) : map['winner'];
    final winner = rawWinner is Map
        ? _asMap(rawWinner['character'])['characterName']?.toString()
        : rawWinner?.toString();
    if (winner != null) setState(() => _gameWinner = winner);
    final l10n = AppLocalizations.of(context);
    final classicVictory = winner == _controller.me?.character.name;
    final (message, isVictory) = isCtf
        ? _ctfVictoryMessage(rawWinner)
        : (
            classicVictory
                ? l10n.gameVictorySelf
                : l10n.gameVictoryOther(winner ?? l10n.gameUnknownPlayer),
            classicVictory,
          );
    final navigator = Navigator.of(context, rootNavigator: true);
    final route = pixelAlertRoute<void>(
      context,
      message: message,
      // A defeat is shown in red, a victory in green.
      type: isVictory ? PixelAlertType.success : PixelAlertType.error,
      buttons: const <String, void>{},
    );
    unawaited(
      Future<void>.delayed(const Duration(seconds: 3), () {
        if (route.isActive) navigator.pop();
      }),
    );
    await navigator.push(route);
    if (!mounted) return;
    _leavingGame = true;
    _goingToStats = true;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(
        builder: (_) => StatsPage(
          roomId: _controller.roomId,
          playerName: _controller.me?.character.name ?? '',
        ),
      ),
    );
  }

  (String, bool) _ctfVictoryMessage(dynamic rawWinner) {
    final l10n = AppLocalizations.of(context);
    if (rawWinner is! Map) return (l10n.gameOverGeneric, false);
    final winner = GamePlayer.fromJson(rawWinner);
    GameTeam? winnerTeam;
    GameTeam? myTeam;
    for (final team in _controller.teams) {
      if (team.members.any((player) => player.playerId == winner.playerId)) {
        winnerTeam = team;
      }
      if (team.members.any(
        (player) => player.playerId == _controller.playerId,
      )) {
        myTeam = team;
      }
    }
    final name = winner.character.name ?? '';
    // Two unknown teams must not read as a shared victory.
    if (winnerTeam == null) return (l10n.gameVictoryOther(name), false);
    return winnerTeam.name == myTeam?.name
        ? (l10n.gameCtfVictorySelf(name), true)
        : (l10n.gameCtfVictoryOther(name, _teamLabel(winnerTeam.name)), false);
  }

  // The server's team names are French wire values (common/enums/team.enum.ts).
  String _teamLabel(String team) {
    final l10n = AppLocalizations.of(context);
    return switch (team) {
      'équipe rouge' => l10n.statsTeamA,
      'équipe verte' => l10n.statsTeamB,
      _ => team,
    };
  }

  Widget _combatOverlay() {
    final combat = _combat!;
    final attacker = _asMap(_asMap(combat['attacker'])['player']);
    final defender = _asMap(_asMap(combat['defender'])['player']);
    return ColoredBox(
      color: Colors.black54,
      child: SafeArea(
        child: Center(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Container(
              width: 648,
              height: 750,
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: AppPalette.of(context).isOrbital
                    ? AppPalette.of(context).surface
                    : const Color(0xFFBEC5FF),
                borderRadius: BorderRadius.circular(12),
                boxShadow: const [
                  BoxShadow(
                    color: Colors.black45,
                    blurRadius: 20,
                    offset: Offset(0, 8),
                  ),
                ],
              ),
              child: Column(
                children: [
                  Container(
                    width: double.infinity,
                    height: 60,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFF667EEA), Color(0xFF764BA2)],
                      ),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: Colors.white, width: 2),
                      boxShadow: const [
                        BoxShadow(color: Colors.black38, blurRadius: 8),
                      ],
                    ),
                    child: Text(
                      AppLocalizations.of(context)
                          .gameCombatTime(_combatSeconds ?? 0),
                      style: _combatPixel(16, Colors.white),
                    ),
                  ),
                  const SizedBox(height: 28),
                  Text(
                    AppLocalizations.of(context)
                        .gameChallengeLabel(
                          _playerName(attacker),
                          _playerName(defender),
                        )
                        .toUpperCase(),
                    textAlign: TextAlign.center,
                    style: _combatPixel(30, const Color(0xFF3A0CA3)),
                  ),
                  const SizedBox(height: 26),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _combatant(attacker),
                      Image.asset(
                        'assets/objects/swords.png',
                        width: 100,
                        height: 100,
                        fit: BoxFit.contain,
                      ),
                      _combatant(defender),
                    ],
                  ),
                  const SizedBox(height: 30),
                  Text(
                    AppLocalizations.of(context).gameChoosePostureLabel,
                    style: _combatText(16),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      _combatButton(
                        AppLocalizations.of(context).gameOffensivePosture,
                        'Attack',
                      ),
                      const SizedBox(width: 10),
                      _combatButton(
                        AppLocalizations.of(context).gameDefensivePosture,
                        'Defense',
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Expanded(
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        border: Border.all(color: Colors.black, width: 2),
                      ),
                      child: ListView(
                        children: _combatLog
                            .map(
                              (line) => Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 4,
                                ),
                                child: Text(line, style: _combatText(14)),
                              ),
                            )
                            .toList(),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _combatant(Map<String, dynamic> player) {
    final parsed = GamePlayer.fromJson(player);
    final maxLife = parsed.character.attributeBonus == 'life' ? 6 : 4;
    final life = parsed.lifePoints.clamp(0, maxLife);
    return SizedBox(
      width: 200,
      child: Column(
        children: [
          Container(
            width: 150,
            height: 150,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: Colors.black, width: 2),
            ),
            clipBehavior: Clip.antiAlias,
            child: Image.asset(
              _localAvatar(parsed.character.avatar),
              fit: BoxFit.cover,
            ),
          ),
          const SizedBox(height: 8),
          Container(
            width: 200,
            height: 24,
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: const Color(0xFF333333),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Stack(
              children: [
                Positioned.fill(
                  child: FractionallySizedBox(
                    alignment: Alignment.centerLeft,
                    widthFactor: maxLife == 0 ? 0 : life / maxLife,
                    child: const DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [Color(0xFFF72585), Color(0xFF4361EE)],
                        ),
                      ),
                    ),
                  ),
                ),
                Center(
                  child: Text(
                    '$life/$maxLife',
                    style: _combatPixel(14, Colors.white),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _combatButton(String label, String choice) {
    final selected = _selectedCombatChoice == choice;
    return SizedBox(
      width: 250,
      height: 52,
      child: OutlinedButton(
        onPressed:
            _combatActionsDisabled || (_combatChoiceSubmitted && !selected)
            ? null
            : () => _chooseCombat(choice),
        style: OutlinedButton.styleFrom(
          foregroundColor: Colors.white,
          disabledForegroundColor: Colors.white54,
          backgroundColor: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).action
              : (selected ? const Color(0xFFF72585) : const Color(0xFF3A0CA3)),
          disabledBackgroundColor: selected
              ? const Color(0xFFF72585)
              : const Color(0xFF3A0CA3),
          side: const BorderSide(color: Colors.black, width: 3),
          shape: const RoundedRectangleBorder(),
          shadowColor: selected ? const Color(0xFFF72585) : Colors.black,
          elevation: selected ? 12 : 5,
          textStyle: GoogleFonts.pixelifySans(
            fontSize: 16,
            fontWeight: FontWeight.w700,
          ),
        ),
        child: Text(label),
      ),
    );
  }

  String _playerName(Map<String, dynamic> player) =>
      _asMap(player['character'])['characterName']?.toString() ?? '';

  TextStyle _combatPixel(double size, Color color) => GoogleFonts.pixelifySans(
    color: color,
    fontSize: size,
    fontWeight: FontWeight.w700,
  );

  TextStyle _combatText(double size) =>
      TextStyle(color: Colors.black, fontSize: size);

  void _chooseCombat(String choice) {
    if (_combatChoiceSubmitted) return;
    final room = _combat?['combatRoomId']?.toString();
    final name = _controller.me?.character.name;
    if (room == null || name == null) return;
    setState(() {
      _combatChoiceSubmitted = true;
      _selectedCombatChoice = choice;
      _combatLog.add(AppLocalizations.of(context).gameWaitingOpponent);
    });
    _controller.makeCombatChoice(room, name, choice);
  }

  void _showCombatResult(String? winnerName) {
    final mine = _controller.me?.character.name;
    final l10n = AppLocalizations.of(context);
    final message = winnerName == null
        ? l10n.gameCombatDraw
        : winnerName == mine
        ? l10n.gameCombatVictorySelf
        : l10n.gameCombatVictoryOther(winnerName);
    setState(() => _combatResultMessage = message);
    _combatResultTimer?.cancel();
    _combatResultTimer = Timer(const Duration(seconds: 3), () {
      if (!mounted) return;
      setState(() {
        _combatResultMessage = null;
      });
      _controller.finishCombat(winnerName);
    });
  }

  void _closeCombatResult() {
    if (!mounted) return;
    setState(() => _combatResultMessage = null);
  }

  Widget _waitingOverlay() => ColoredBox(
    color: Colors.black54,
    child: Center(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: .08),
          border: Border.all(color: Colors.white.withValues(alpha: .15)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                AppLocalizations.of(context).gameAwaitingPlayerResponse,
                style: const TextStyle(color: Colors.white, fontSize: 18),
              ),
              const SizedBox(height: 20),
              const CircularProgressIndicator(color: Color(0xFF7900BF)),
            ],
          ),
        ),
      ),
    ),
  );

  Widget _combatResult(String message) => Positioned(
    top: 20,
    left: 0,
    right: 0,
    child: Center(
      child: Container(
        width: 528,
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
        decoration: BoxDecoration(
          color: const Color(0xFF4361EE),
          border: Border.all(color: Colors.black, width: 3),
          boxShadow: const [
            BoxShadow(color: Colors.black, offset: Offset(6, 6)),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Flexible(
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 15),
                child: Text(message, style: _combatPixel(18, Colors.white)),
              ),
            ),
            const SizedBox(width: 12),
            GestureDetector(
              onTap: _closeCombatResult,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: const Color(0xFF4361EE),
                  border: Border.all(color: Colors.black, width: 3),
                  boxShadow: const [
                    BoxShadow(color: Colors.black, offset: Offset(3, 3)),
                  ],
                ),
                child: Text('x', style: _combatPixel(18, Colors.black)),
              ),
            ),
          ],
        ),
      ),
    ),
  );

  Future<void> _showFlagTransferError(GameNotice notice) async {
    if (!mounted) return;
    await showPixelAlert<void>(
      context,
      message: _gameNotice(notice),
      type: PixelAlertType.error,
      buttons: const {'OK': null},
    );
  }

  Widget _header() => Container(
    height: 58,
    padding: const EdgeInsets.symmetric(horizontal: 12),
    decoration: _pageHeaderDecoration(context),
    child: Row(
      children: [
        OutlinedButton.icon(
          onPressed: _abandonGame,
          icon: const Icon(Icons.chevron_left),
          label: Text(AppLocalizations.of(context).gameAbandonButton),
          style: _buttonStyle(context),
        ),
        Expanded(
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (_controller.isDebug) ...[
                Container(
                  key: const ValueKey('game-debug-badge'),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFB347),
                    border: Border.all(color: const Color(0xFFF59E0B)),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.construction,
                        size: 18,
                        color: Color(0xFF211300),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        AppLocalizations.of(context).gameDebugLabel,
                        style: _pixel.copyWith(
                          fontSize: 18,
                          color: const Color(0xFF211300),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
              ],
              Flexible(
                child: Text(
                  _statusText,
                  textAlign: TextAlign.center,
                  style: _pixel.copyWith(fontSize: 28),
                ),
              ),
            ],
          ),
        ),
        SizedBox(
          width: 105,
          child: Text(
            '${_controller.boardSize}X${_controller.boardSize}',
            textAlign: TextAlign.end,
            style: _pixel.copyWith(fontSize: 22),
          ),
        ),
      ],
    ),
  );

  Future<void> _abandonGame() async {
    final confirmed = await showPixelConfirmation(
      context,
      // In a drop-in/drop-out game, leaving is not for good.
      message: widget.game.isDropInDropOut
          ? AppLocalizations.of(context).gameAbandonConfirmationDropIn
          : AppLocalizations.of(context).gameAbandonConfirmation,
    );
    if (!confirmed || !mounted) return;
    _controller.abandonGame();
  }

  Future<void> _handleGameTerminated(GameNotice notice) async {
    if (_leavingGame || !mounted) return;
    _leavingGame = true;
    var message = _gameNotice(notice);
    if (notice == GameNotice.terminated) {
      final reward = await _awaitReward();
      if (!mounted) return;
      if (reward != null) {
        message =
            '$message ${rewardMessage(AppLocalizations.of(context), reward)}';
      }
    }
    if (!mounted) return;
    await showPixelError(context, message: message);
    if (mounted) _returnHome();
  }

  // A game cut short sends its players home instead of to the stats, so what
  // it paid is told with its notice. The server pays it right after ending
  // the game: it is waited for a moment.
  Future<GameReward?> _awaitReward() async {
    final wallet = WalletScope.maybeOf(context);
    if (wallet == null) return null;
    final roomId = _controller.roomId;
    final arrived = wallet.rewardFor(roomId);
    if (arrived != null) return arrived;

    final completer = Completer<GameReward?>();
    void onWallet() {
      final reward = wallet.rewardFor(roomId);
      if (reward != null && !completer.isCompleted) completer.complete(reward);
    }

    wallet.addListener(onWallet);
    try {
      return await completer.future.timeout(_rewardWait, onTimeout: () => null);
    } finally {
      wallet.removeListener(onWallet);
    }
  }

  static const _rewardWait = Duration(seconds: 2);

  String _gameNotice(GameNotice notice) {
    final l10n = AppLocalizations.of(context);
    return switch (notice) {
      GameNotice.terminated => l10n.gameTerminatedFallback,
      GameNotice.flagTransferFailed => l10n.gameFlagTransferError,
    };
  }

  void _returnHome() {
    if (!mounted) return;
    _leavingGame = true;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute<void>(builder: (_) => const HomePage()),
      (_) => false,
    );
  }

  Future<void> _answerFlagTransfer(Map<String, dynamic> request) async {
    if (!mounted) return;
    final message = flagTransferRequestMessage(
      AppLocalizations.of(context),
      request,
    );
    if (message == null) return;
    final accepted = await showPixelAlert<bool>(
      context,
      message: message,
      type: PixelAlertType.info,
      buttons: {
        AppLocalizations.of(context).gameRefuseButton: false,
        AppLocalizations.of(context).gameAcceptButton: true,
      },
    );
    if (accepted != null) _controller.respondFlagTransfer(request, accepted);
  }

  Widget _desktopGameLayout() => Row(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Expanded(
        flex: 25,
        child: Column(
          children: [
            Expanded(child: _turnPanel()),
            const SizedBox(height: 6),
            Expanded(flex: 2, child: _CharacterPanel(controller: _controller)),
          ],
        ),
      ),
      const SizedBox(width: 6),
      Expanded(flex: 48, child: _BoardPanel(controller: _controller)),
      const SizedBox(width: 6),
      Expanded(
        flex: 25,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // As tall as the list: the space left below it is the chat's.
            _PlayerPanel(controller: _controller),
            const SizedBox(height: 6),
            const Expanded(child: ChatAnchorTarget()),
          ],
        ),
      ),
    ],
  );

  Widget _turnPanel() => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(12),
    decoration: _gamePanelDecoration(context),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.spaceAround,
      children: [
        // Drawn like the pixel buttons; the end-turn button took the former
        // gradient (same swap as the heavy client).
        Container(
          width: 210,
          padding: const EdgeInsets.symmetric(vertical: 14),
          decoration: BoxDecoration(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).action
                : _purple,
            border: Border.fromBorderSide(
              BorderSide(color: AppPalette.of(context).outline, width: 3),
            ),
            boxShadow: [
              BoxShadow(
                color: AppPalette.of(context).isOrbital
                    ? AppPalette.of(context).shadow
                    : Colors.black,
                offset: const Offset(3, 3),
              ),
            ],
          ),
          child: Text(
            _controller.turnPhase == TurnPhase.transition
                ? AppLocalizations.of(context)
                      .gameNextTurnTimer(_controller.secondsRemaining ?? 0)
                : AppLocalizations.of(context)
                      .gameTurnTimer(_controller.secondsRemaining ?? 0),
            textAlign: TextAlign.center,
            style: _pixel.copyWith(fontSize: 16, color: Colors.white),
          ),
        ),
        SizedBox(
          width: 210,
          child: Opacity(
            opacity: _controller.isMyTurn ? 1 : .45,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: AppPalette.of(context).isOrbital
                      ? [
                          AppPalette.of(context).action,
                          AppPalette.of(context).actionStrong,
                        ]
                      : const [Color(0xFF687DE5), Color(0xFF7D50AC)],
                ),
                borderRadius: BorderRadius.circular(8),
              ),
              child: OutlinedButton(
                onPressed: _controller.isMyTurn ? _controller.endTurn : null,
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.white,
                  disabledForegroundColor: Colors.white,
                  backgroundColor: Colors.transparent,
                  side: BorderSide(
                    color: AppPalette.of(context).isOrbital
                        ? AppPalette.of(context).outline
                        : Colors.white,
                    width: 2,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  textStyle: GoogleFonts.pixelifySans(
                    fontWeight: FontWeight.bold,
                    fontSize: 18,
                  ),
                ),
                child: Text(AppLocalizations.of(context).gameEndTurnButton),
              ),
            ),
          ),
        ),
      ],
    ),
  );

  /// Mirrors heavy_client's `GamePageComponent.createCustomMessage`.
  String get _statusText {
    final l10n = AppLocalizations.of(context);
    final winner = _gameWinner;
    if (winner != null && winner.isNotEmpty) {
      return winner == _controller.me?.character.name
          ? l10n.gameWinnerSelfStatus
          : l10n.gameWinnerOtherStatus(winner);
    }
    return _turnStatusText(l10n);
  }

  String _turnStatusText(AppLocalizations l10n) {
    if (_spectatingCombat) return l10n.gameCombatInProgress;
    if (_controller.turnPhase == TurnPhase.transition) {
      final next = _controller.nextPlayer;
      if (next == null) return l10n.gameInProgress;
      if (next.playerId == _controller.playerId) return l10n.gameYouAreNext;
      return l10n.gameNextPlayer(next.character.name ?? '...');
    }
    if (_controller.isMyTurn) return l10n.gameYourTurn;
    return l10n.gamePlayerTurn(
      _controller.currentPlayer?.character.name ?? '...',
    );
  }
}

class _BoardPanel extends StatelessWidget {
  const _BoardPanel({required this.controller});
  final GameSessionController controller;

  @override
  Widget build(BuildContext context) {
    final tiles = controller.board.tiles;
    GamePlayer? flagHolder;
    for (final player in controller.players) {
      if (player.hasFlag) {
        flagHolder = player;
        break;
      }
    }
    final flagStart = flagHolder?.initialPosition;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onPanEnd:
          controller.isMyTurn &&
              !controller.movePending &&
              !controller.actionMode
          ? (details) => _handleSwipe(details.velocity.pixelsPerSecond)
          : null,
      child: Container(
        decoration: _gamePanelDecoration(context),
        padding: const EdgeInsets.all(10),
        child: Center(
          child: AspectRatio(
            aspectRatio: 1,
            child: GridView.builder(
              // Our player's marker may float above the top row.
              clipBehavior: Clip.none,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: controller.boardSize,
              ),
              itemCount: tiles.length,
              itemBuilder: (context, index) => _GameTileView(
                tile: tiles[index],
                isMine: tiles[index].player?.playerId == controller.playerId,
                accessible: controller.isAccessible(tiles[index]),
                actionable:
                    controller.actionMode &&
                    controller.isActionable(tiles[index]),
                debugJump:
                    controller.isDebug &&
                    controller.isMyTurn &&
                    !controller.movePending &&
                    !controller.actionMode,
                highlightStartingPoint:
                    flagStart != null &&
                    tiles[index].position.x == flagStart.x &&
                    tiles[index].position.y == flagStart.y,
                // As on the heavy client, debug mode adds the jump without
                // taking away the normal moves, actions or tile info.
                onTap: () => controller.actionMode
                    ? controller.requestInteraction(tiles[index])
                    : controller.requestDebugJump(tiles[index]),
              ),
            ),
          ),
        ),
      ),
    );
  }

  void _handleSwipe(Offset velocity) {
    const minimumVelocity = 120.0;
    if (velocity.distance < minimumVelocity) return;
    if (velocity.dx.abs() > velocity.dy.abs()) {
      controller.requestMove(x: velocity.dx > 0 ? 1 : -1, y: 0);
    } else {
      controller.requestMove(x: 0, y: velocity.dy > 0 ? 1 : -1);
    }
  }
}

class _GameTileView extends StatefulWidget {
  const _GameTileView({
    required this.tile,
    required this.accessible,
    this.isMine = false,
    required this.actionable,
    required this.debugJump,
    required this.highlightStartingPoint,
    required this.onTap,
  });
  final GameTile tile;

  /// Whether our own player stands here: only we see the marker above it.
  final bool isMine;
  final bool accessible;
  final bool actionable;
  final bool debugJump;
  final bool highlightStartingPoint;
  final VoidCallback onTap;

  @override
  State<_GameTileView> createState() => _GameTileViewState();
}

class _GameTileViewState extends State<_GameTileView> {
  Timer? _infoTimer;
  Timer? _closeInfoTimer;
  OverlayEntry? _infoOverlay;
  bool _infoWasShown = false;

  @override
  void dispose() {
    _infoTimer?.cancel();
    _closeInfoTimer?.cancel();
    _infoOverlay?.remove();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: (_) {
      _infoWasShown = false;
      _infoTimer?.cancel();
      _infoTimer = Timer(const Duration(seconds: 1), _showInfoOverlay);
    },
    onPointerUp: (_) => _infoTimer?.cancel(),
    onPointerCancel: (_) => _infoTimer?.cancel(),
    child: InkWell(
      onTap: widget.actionable || widget.debugJump
          ? () {
              if (!_infoWasShown) widget.onTap();
            }
          : null,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: widget.actionable
              ? Border.all(color: const Color(0xFF40FFC9), width: 2)
              : widget.accessible
              ? Border.all(color: _currentPlayer, width: 2)
              : null,
          image: DecorationImage(
            image: AssetImage(_tileImage(widget.tile.type)),
            fit: BoxFit.cover,
          ),
        ),
        child: Stack(
          alignment: Alignment.center,
          // Our player's marker floats above the tile.
          clipBehavior: Clip.none,
          children: [
            for (final item in widget.tile.items)
              Positioned.fill(
                child: _BoardItemImage(
                  path: _itemImage(item),
                  highlighted:
                      widget.highlightStartingPoint &&
                      item.type == 'StartingPoint',
                ),
              ),
            if (widget.tile.player case final player?)
              Positioned.fill(
                child: Image.asset(
                  _localAvatar(player.character.avatar),
                  fit: BoxFit.contain,
                  errorBuilder: (_, _, _) => const Icon(Icons.person),
                ),
              ),
            if (widget.tile.player != null && widget.isMine)
              const Positioned.fill(child: _MyPlayerMarker()),
            if (widget.tile.teleportationPairIndex case final pair?)
              Positioned(
                top: 1,
                right: 1,
                child: CircleAvatar(
                  radius: 8,
                  backgroundColor: const Color(0xFA81B3D4),
                  child: Text('$pair', style: const TextStyle(fontSize: 9)),
                ),
              ),
          ],
        ),
      ),
    ),
  );

  void _showInfoOverlay() {
    if (!mounted) return;
    _infoWasShown = true;
    _infoOverlay?.remove();
    _closeInfoTimer?.cancel();
    final box = context.findRenderObject() as RenderBox?;
    final overlay = Overlay.of(context);
    if (box == null || !box.hasSize) return;
    final origin = box.localToGlobal(Offset.zero);
    final screen = MediaQuery.sizeOf(context);
    const width = 150.0;
    final estimatedHeight = widget.tile.player == null ? 55.0 : 155.0;
    final left = (origin.dx + box.size.width / 2 - width / 2).clamp(
      5.0,
      screen.width - width - 5,
    );
    final fitsAbove = origin.dy >= estimatedHeight + 5;
    final top = fitsAbove
        ? origin.dy - estimatedHeight - 5
        : origin.dy + box.size.height + 5;

    _infoOverlay = OverlayEntry(
      builder: (_) => Positioned(
        left: left,
        top: top,
        width: width,
        child: IgnorePointer(
          child: Material(
            color: Colors.transparent,
            child: Container(
              constraints: const BoxConstraints(minWidth: 100, maxWidth: 150),
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 5),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(8),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x40000000),
                    blurRadius: 8,
                    offset: Offset(0, 2),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (widget.tile.player case final player?) ...[
                    Text(
                      player.character.name ??
                          AppLocalizations.of(context).gamePlayerFallback,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.black,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Image.asset(
                      _localAvatar(player.character.avatar),
                      width: 80,
                      height: 80,
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => const Icon(
                        Icons.person,
                        color: Colors.black,
                        size: 60,
                      ),
                    ),
                    const SizedBox(height: 4),
                  ],
                  Text(
                    _tileDescription(
                      AppLocalizations.of(context),
                      widget.tile.type,
                    ),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.black,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    overlay.insert(_infoOverlay!);
    _closeInfoTimer = Timer(const Duration(seconds: 2), () {
      _infoOverlay?.remove();
      _infoOverlay = null;
    });
  }
}

/// The triangle bobbing above our own character, as in sports games: only
/// drawn on our screen, so the other players never see it.
class _MyPlayerMarker extends StatefulWidget {
  const _MyPlayerMarker();

  @override
  State<_MyPlayerMarker> createState() => _MyPlayerMarkerState();
}

class _MyPlayerMarkerState extends State<_MyPlayerMarker>
    with SingleTickerProviderStateMixin {
  late final AnimationController _bob = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Still there, just not bobbing, when the system asks for less motion.
    if (MediaQuery.disableAnimationsOf(context)) {
      _bob.stop();
    } else if (!_bob.isAnimating) {
      _bob.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _bob.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      // Same as the heavy client: 28% of the tile, floating above it with its
      // tip just over the character's head (the sprites leave 8-22% of empty
      // space at the top). Neither the tile nor the board clips it, and the
      // row above is painted before this one.
      final width = constraints.maxWidth * .28;
      final height = width * 20 / 24;
      return IgnorePointer(
        child: Semantics(
          key: const ValueKey('my-player-marker'),
          label: AppLocalizations.of(context).mePrefix.trim(),
          child: AnimatedBuilder(
            animation: _bob,
            builder: (context, child) => Transform.translate(
              offset: Offset(
                0,
                constraints.maxHeight * -.16 -
                    height * .18 * Curves.easeInOut.transform(_bob.value),
              ),
              child: child,
            ),
            child: Align(
              alignment: Alignment.topCenter,
              child: CustomPaint(
                size: Size(width, height),
                painter: const _MyPlayerMarkerPainter(),
              ),
            ),
          ),
        ),
      );
    },
  );
}

class _MyPlayerMarkerPainter extends CustomPainter {
  const _MyPlayerMarkerPainter();

  @override
  void paint(Canvas canvas, Size size) {
    // The heavy client's SVG: points 2,2 22,2 12,18 in a 24x20 box.
    final sx = size.width / 24;
    final sy = size.height / 20;
    final path = Path()
      ..moveTo(2 * sx, 2 * sy)
      ..lineTo(22 * sx, 2 * sy)
      ..lineTo(12 * sx, 18 * sy)
      ..close();
    // Flash green: yellow already marks the reachable tiles and the current
    // turn.
    canvas.drawPath(path, Paint()..color = _myPlayerMarker);
    canvas.drawPath(
      path,
      Paint()
        ..color = Colors.black
        ..style = PaintingStyle.stroke
        ..strokeJoin = StrokeJoin.round
        ..strokeWidth = 2.5 * sx,
    );
  }

  @override
  bool shouldRepaint(_MyPlayerMarkerPainter oldDelegate) => false;
}

class _BoardItemImage extends StatefulWidget {
  const _BoardItemImage({required this.path, required this.highlighted});

  final String path;
  final bool highlighted;

  @override
  State<_BoardItemImage> createState() => _BoardItemImageState();
}

class _BoardItemImageState extends State<_BoardItemImage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _glowController = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1300),
  );

  @override
  void initState() {
    super.initState();
    if (widget.highlighted) _glowController.repeat(reverse: true);
  }

  @override
  void didUpdateWidget(covariant _BoardItemImage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.highlighted == oldWidget.highlighted) return;
    if (widget.highlighted) {
      _glowController.repeat(reverse: true);
    } else {
      _glowController
        ..stop()
        ..value = 0;
    }
  }

  @override
  void dispose() {
    _glowController.dispose();
    super.dispose();
  }

  Widget _image() => Image.asset(
    widget.path,
    fit: BoxFit.contain,
    errorBuilder: (_, _, _) => const SizedBox.shrink(),
  );

  @override
  Widget build(BuildContext context) {
    if (!widget.highlighted) return _image();
    return AnimatedBuilder(
      animation: _glowController,
      builder: (context, child) {
        final progress = _glowController.value;
        return Transform.scale(
          scale: 1 + .07 * progress,
          child: Stack(
            fit: StackFit.expand,
            children: [
              ImageFiltered(
                imageFilter: ui.ImageFilter.blur(
                  sigmaX: 5 + 7 * progress,
                  sigmaY: 5 + 7 * progress,
                ),
                child: ColorFiltered(
                  colorFilter: ColorFilter.mode(
                    Color.lerp(
                      const Color(0xE6FFFF78),
                      const Color(0xFFFFE63C),
                      progress,
                    )!,
                    BlendMode.srcIn,
                  ),
                  child: _image(),
                ),
              ),
              _image(),
            ],
          ),
        );
      },
    );
  }
}

class _PlayerPanel extends StatelessWidget {
  const _PlayerPanel({required this.controller});
  final GameSessionController controller;

  // In CTF a name takes its team's color instead of its equipped one.
  Color? _teamColor(GamePlayer player) {
    if (controller.mode != GameMode.ctf) return null;
    for (var index = 0; index < controller.teams.length; index++) {
      if (controller.teams[index].members.any(
        (member) => member.playerId == player.playerId,
      )) {
        return index == 0 ? const Color(0xFFFF4D4D) : const Color(0xFF3DDC5C);
      }
    }
    return Colors.white;
  }

  Color _botColor(GamePlayer player) =>
      player.profile == 'aggressive' ? Colors.red : const Color(0xFFADD8E6);

  @override
  Widget build(BuildContext context) => Container(
    decoration: _gamePanelDecoration(context),
    padding: const EdgeInsets.all(8),
    child: ListView.separated(
      shrinkWrap: true,
      itemCount: controller.players.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (context, index) {
        final player = controller.players[index];
        final isMe = player.playerId == controller.playerId;
        final current = player.playerId == controller.currentPlayer?.playerId;
        return Opacity(
          opacity: player.isActive ? 1 : .6,
          child: Container(
            height: 66,
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: isMe ? const Color(0xFF2600A6) : _blue,
              border: Border.all(
                color: current ? _currentPlayer : Colors.black,
                width: current ? 2 : 3,
              ),
              boxShadow: current
                  ? const [BoxShadow(color: _currentPlayer, blurRadius: 15)]
                  : const [
                      BoxShadow(color: Colors.black, offset: Offset(3, 3)),
                    ],
            ),
            child: Row(
              children: [
                PlayerAvatarStack(
                  playerId: player.playerId,
                  characterAsset: _localAvatar(player.character.avatar),
                  accountAvatar: player.accountAvatar,
                  width: 56,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: NameEffectText(
                    '${isMe ? AppLocalizations.of(context).mePrefix : ''}${player.character.name ?? AppLocalizations.of(context).gameUnnamedPlayer}',
                    itemId: _teamColor(player) == null
                        ? player.accountNameColor
                        : null,
                    overflow: TextOverflow.ellipsis,
                    maxLines: 1,
                    style: _pixelStyle(context, 16, color: Colors.white)
                        .copyWith(
                          color: _teamColor(player) ?? Colors.white,
                          decoration: player.isActive
                              ? TextDecoration.none
                              : TextDecoration.lineThrough,
                        ),
                  ),
                ),
                if (player.hasFlag)
                  const Padding(
                    padding: EdgeInsets.only(left: 4),
                    child: Icon(Icons.flag, color: Color(0xFFFFD700), size: 22),
                  ),
                if (player.isVirtual)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    child: Icon(
                      Icons.smart_toy,
                      color: _botColor(player),
                      size: 20,
                    ),
                  ),
                if (player.isOrganizer)
                  const Padding(
                    padding: EdgeInsets.only(right: 10),
                    child: Icon(Icons.star, color: Colors.white, size: 25),
                  ),
                const Icon(Icons.emoji_events, size: 17, color: Colors.amber),
                Text(
                  ' : ${player.wins}',
                  style: _pixelStyle(context, 14, color: Colors.white),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

class _CharacterPanel extends StatelessWidget {
  const _CharacterPanel({required this.controller});
  final GameSessionController controller;

  @override
  Widget build(BuildContext context) {
    final player = controller.me;
    final maxLife = player?.character.attributeBonus == 'life' ? 6 : 4;
    final maxMovement = player?.character.attributeBonus == 'speed' ? 6 : 4;
    final position = player?.position;
    final isOnIce =
        position != null &&
        controller.board.tiles.any(
          (tile) =>
              tile.position.x == position.x &&
              tile.position.y == position.y &&
              tile.type == TileType.ice,
        );
    final combatAttribute = isOnIce ? 2 : 4;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: _gamePanelDecoration(context),
      child: player == null
          ? Center(child: Text(AppLocalizations.of(context).gamePlayerNotFound))
          : SingleChildScrollView(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        flex: 40,
                        child: Image.asset(
                          _localAvatar(player.character.avatar),
                          height: 120,
                          fit: BoxFit.contain,
                        ),
                      ),
                      Expanded(
                        flex: 60,
                        child: Column(
                          children: [
                            Text(
                              player.character.name ?? '',
                              textAlign: TextAlign.center,
                              style: _pixelStyle(context, 22),
                            ),
                            const SizedBox(height: 14),
                            _StatBar(
                              icon: Icons.favorite,
                              value: player.lifePoints,
                              maximum: maxLife,
                              colors: const [Color(0xFFE32691), _blue],
                            ),
                            const SizedBox(height: 8),
                            _StatBar(
                              icon: Icons.bolt,
                              value: controller.movesRemaining,
                              maximum: maxMovement,
                              colors: const [_purple, Color(0xFF42E8C4)],
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  Row(
                    children: [
                      Expanded(
                        child: _StatBox(
                          icon: Icons.sports_mma,
                          value: combatAttribute,
                          text: player.character.diceBonus == 'attack'
                              ? 'D6'
                              : 'D4',
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _StatBox(
                          icon: Icons.shield,
                          value: combatAttribute,
                          text: player.character.diceBonus == 'defense'
                              ? 'D6'
                              : 'D4',
                        ),
                      ),
                    ],
                  ),
                  Text(
                    AppLocalizations.of(context).gameWins(player.wins),
                    style: _pixelStyle(context, 17),
                  ),
                  Text(
                    AppLocalizations.of(context)
                        .gameRemainingActions(controller.actionsRemaining),
                    style: _pixelStyle(context, 16),
                  ),
                  OutlinedButton(
                    onPressed:
                        controller.isMyTurn &&
                            controller.actionsRemaining > 0 &&
                            !controller.actionPending
                        ? controller.toggleActionMode
                        : null,
                    style: _buttonStyle(context),
                    child: Text(
                      controller.actionMode
                          ? AppLocalizations.of(context).gameCancelAction
                          : AppLocalizations.of(context).gamePerformAction,
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

class _StatBar extends StatelessWidget {
  const _StatBar({
    required this.icon,
    required this.value,
    required this.maximum,
    required this.colors,
  });
  final IconData icon;
  final int value;
  final int maximum;
  final List<Color> colors;

  @override
  Widget build(BuildContext context) => Container(
    height: 30,
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: const Color(0xFF333333),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Stack(
      children: [
        Positioned.fill(
          child: FractionallySizedBox(
            alignment: Alignment.centerLeft,
            widthFactor: maximum == 0 ? 0 : (value / maximum).clamp(0, 1),
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: colors),
              ),
            ),
          ),
        ),
        Center(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 18, color: Colors.white),
              const SizedBox(width: 5),
              Text(
                '$value/$maximum',
                style: _pixelStyle(context, 14, color: Colors.white),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _StatBox extends StatelessWidget {
  const _StatBox({required this.icon, required this.value, required this.text});
  final IconData icon;
  final int value;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 10),
    color: Colors.white10,
    child: Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Icon(icon, size: 18),
        const SizedBox(width: 6),
        Text('$value + $text'),
      ],
    ),
  );
}

BoxDecoration _pageHeaderDecoration(BuildContext context) {
  final light = Theme.of(context).brightness == Brightness.light;
  return BoxDecoration(
    color: light ? AppPalette.of(context).surface : const Color(0x99141428),
    border: Border.all(
      color: light ? AppPalette.of(context).outline : const Color(0x66636463),
      width: 2,
    ),
    borderRadius: BorderRadius.circular(8),
    boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 10)],
  );
}

BoxDecoration _gamePanelDecoration(BuildContext context) {
  final palette = AppPalette.of(context);
  if (!palette.isOrbital) return _darkGamePanelDecoration;
  return BoxDecoration(
    color: palette.panelFill(),
    border: Border.all(color: palette.outline, width: 2),
    borderRadius: const BorderRadius.only(
      topLeft: Radius.circular(10),
      bottomRight: Radius.circular(10),
    ),
    boxShadow: [BoxShadow(color: palette.shadow, offset: const Offset(4, 5))],
  );
}

final BoxDecoration _darkGamePanelDecoration = BoxDecoration(
  color: _gamePanelBackground,
  border: Border.all(color: _gamePanelBorder, width: 2),
  borderRadius: BorderRadius.circular(8),
  boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 10)],
);

ButtonStyle _buttonStyle(BuildContext context) => OutlinedButton.styleFrom(
  foregroundColor: Colors.white,
  disabledForegroundColor: Colors.white54,
  backgroundColor: AppPalette.of(context).isOrbital
      ? AppPalette.of(context).action
      : _purple,
  disabledBackgroundColor:
      (AppPalette.of(context).isOrbital
              ? AppPalette.of(context).action
              : _purple)
          .withValues(alpha: .45),
  side: BorderSide(color: AppPalette.of(context).outline, width: 3),
  shape: const RoundedRectangleBorder(),
  textStyle: GoogleFonts.pixelifySans(
    fontWeight: FontWeight.bold,
    fontSize: 16,
  ),
);

TextStyle _pixelStyle(BuildContext context, double size, {Color? color}) =>
    GoogleFonts.pixelifySans(
      color: color ?? AppPalette.of(context).onBackground,
      fontSize: size,
      fontWeight: FontWeight.w700,
    );

String _tileImage(TileType type) => switch (type) {
  TileType.sky => 'assets/tile-images/space-tile.jpg',
  TileType.ice => 'assets/tile-images/ice-tile.jpg',
  TileType.teleportation => 'assets/tile-images/galaxy-tile-1.jpg',
  TileType.openedDoor => 'assets/tile-images/opened-airlock-tile.png',
  TileType.closedDoor => 'assets/tile-images/closed-airloc-tile.png',
  TileType.wall => 'assets/tile-images/wall-tile.jpg',
  TileType.moon => 'assets/tile-images/ground-tile.jpg',
};

String _tileDescription(AppLocalizations l10n, TileType type) => switch (type) {
  TileType.sky => l10n.tileDescriptionSky,
  TileType.ice => l10n.tileDescriptionIce,
  TileType.teleportation => l10n.tileDescriptionTeleportation,
  TileType.openedDoor => l10n.tileDescriptionOpenedDoor,
  TileType.closedDoor => l10n.tileDescriptionClosedDoor,
  TileType.wall => l10n.tileDescriptionWall,
  TileType.moon => l10n.tileDescriptionMoon,
};

String _itemImage(BoardItem item) {
  return switch (item.type) {
    'Flag' => 'assets/objects/flag.png',
    'StartingPoint' => 'assets/objects/starting-point.png',
    'Shuttle' => 'assets/objects/shuttle.png',
    _ => '',
  };
}

String _localAvatar(String? serverPath) {
  final fileName = serverPath?.replaceAll('\\', '/').split('/').last;
  return 'assets/avatars/${fileName ?? ''}';
}

Map<String, dynamic> _asMap(dynamic value) {
  if (value is! Map) return <String, dynamic>{};
  return value.map((key, item) => MapEntry(key.toString(), item));
}

/// A flag transfer request worded in the user's language: the server only
/// sends who asks and whether they give or take the flag (SRS 3.8.1.6). Null
/// for a request without a name.
String? flagTransferRequestMessage(
  AppLocalizations l10n,
  Map<String, dynamic> request,
) {
  final name = request['currPlayerName']?.toString();
  if (name == null || name.isEmpty) return null;
  return request['isGiving'] == true
      ? l10n.gameFlagTransferGiveRequest(name)
      : l10n.gameFlagTransferTakeRequest(name);
}
