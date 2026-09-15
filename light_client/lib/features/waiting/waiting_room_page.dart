import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../character/character_game_service.dart';
import 'waiting_player.dart';
import 'waiting_room_service.dart';

class WaitingRoomPage extends StatefulWidget {
  const WaitingRoomPage({required this.session, super.key});

  final GameSession session;

  @override
  State<WaitingRoomPage> createState() => _WaitingRoomPageState();
}

class _WaitingRoomPageState extends State<WaitingRoomPage> {
  final _service = WaitingRoomService();
  final _subscriptions = <StreamSubscription<dynamic>>[];
  List<WaitingPlayer> _players = const [];
  String? _alert;
  bool _showingForcedDeparture = false;

  @override
  void initState() {
    super.initState();
    _subscriptions.add(
      _service.players.listen((players) {
        if (mounted) setState(() => _players = players);
      }),
    );
    _subscriptions.add(
      _service.messages.listen((message) {
        if (mounted) setState(() => _alert = message);
      }),
    );
    _subscriptions.add(
      _service.kickedPlayers.listen((message) {
        if (mounted) _showForcedDeparture(message);
      }),
    );
    _subscriptions.add(
      _service.organizerDepartures.listen((message) {
        if (!mounted || widget.session.isOrganizer) return;
        _showForcedDeparture(message);
      }),
    );
    _service.start(widget.session.roomId).catchError((_) {
      if (mounted) setState(() => _alert = 'Impossible de charger la salle.');
    });
  }

  @override
  void dispose() {
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _service.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GameSelectionScaffold(
      title: 'PAGE D’ATTENTE',
      alertMessage: _alert,
      onBack: () => _service.quit(widget.session.roomId),
      confirmBack: _confirmExit,
      popToRootOnBack: true,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 700;
          final players = _playersPanel();
          final side = _sidePanel();
          return Padding(
            padding: const EdgeInsets.all(12),
            child: wide
                ? Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(flex: 71, child: players),
                      const SizedBox(width: 12),
                      Expanded(flex: 26, child: side),
                    ],
                  )
                : Column(
                    children: [
                      Expanded(flex: 3, child: players),
                      const SizedBox(height: 10),
                      Expanded(child: side),
                    ],
                  ),
          );
        },
      ),
    );
  }

  Future<bool> _confirmExit() async {
    const message = 'Es-tu sûr de vouloir quitter la vue d’attente ?';
    return await showDialog<bool>(
          context: context,
          barrierDismissible: true,
          builder: (context) => Dialog(
            backgroundColor: Colors.transparent,
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                minWidth: 350,
                maxWidth: 550,
                minHeight: 250,
              ),
              child: Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AppTheme.lightBlue,
                  border: Border.all(color: Colors.black, width: 3),
                  boxShadow: const [
                    BoxShadow(color: Colors.white, offset: Offset(9, 9)),
                  ],
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      message,
                      textAlign: TextAlign.center,
                      style: GoogleFonts.pixelifySans(
                        color: Colors.black,
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 34),
                    Row(
                      children: [
                        Expanded(
                          child: _dialogButton(
                            context,
                            'Annuler',
                            false,
                            Colors.white,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _dialogButton(
                            context,
                            'Confirmer',
                            true,
                            AppTheme.midBlue,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ) ??
        false;
  }

  Future<void> _showForcedDeparture(String message) async {
    if (_showingForcedDeparture) return;
    _showingForcedDeparture = true;
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => Dialog(
        backgroundColor: Colors.transparent,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 300, maxWidth: 500),
          child: Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: const Color(0xFFFFD6D6),
              border: Border.all(color: Colors.black, width: 3),
              borderRadius: BorderRadius.circular(12),
              boxShadow: const [
                BoxShadow(color: Color(0xFFFFB3B3), offset: Offset(9, 9)),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: GoogleFonts.pixelifySans(
                    color: const Color(0xFF7A0000),
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 24),
                OutlinedButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    backgroundColor: const Color(0xFFFF4D4D),
                    side: const BorderSide(color: Colors.black, width: 3),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(6),
                    ),
                    minimumSize: const Size(110, 44),
                    textStyle: GoogleFonts.pixelifySans(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  child: const Text('OK'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
  }

  Widget _dialogButton(
    BuildContext context,
    String label,
    bool result,
    Color color,
  ) => OutlinedButton(
    onPressed: () => Navigator.of(context).pop(result),
    style: OutlinedButton.styleFrom(
      foregroundColor: Colors.black,
      backgroundColor: color,
      side: const BorderSide(color: Colors.black, width: 3),
      shape: const RoundedRectangleBorder(),
      minimumSize: const Size.fromHeight(44),
      textStyle: GoogleFonts.pixelifySans(
        fontSize: 16,
        fontWeight: FontWeight.w700,
      ),
    ),
    child: Text(label),
  );

  Widget _playersPanel() => Column(
    children: [
      Expanded(
        child: GridView.builder(
          padding: const EdgeInsets.all(10),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            childAspectRatio: 5.5,
            crossAxisSpacing: 10,
            mainAxisSpacing: 10,
          ),
          itemCount: widget.session.maxPlayers,
          itemBuilder: (context, index) => index < _players.length
              ? _playerCard(_players[index])
              : _emptyCard(),
        ),
      ),
      if (widget.session.isOrganizer)
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: OutlinedButton.icon(
            onPressed: null,
            icon: const Icon(Icons.play_arrow),
            label: const Text('Démarrer la partie'),
            style: _actionStyle(),
          ),
        ),
    ],
  );

  Widget _playerCard(WaitingPlayer player) {
    final isMe = player.playerId == widget.session.playerId ||
        player.name == widget.session.playerName;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: isMe ? AppTheme.darkBlue : AppTheme.midBlue,
        border: Border.all(color: Colors.black, width: 3),
        boxShadow: const [BoxShadow(color: Colors.black, offset: Offset(3, 3))],
      ),
      child: Row(
        children: [
          SizedBox(
            width: 54,
            height: double.infinity,
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: Colors.black, width: 2),
              ),
              child: Image.asset(player.avatarPath, fit: BoxFit.cover),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              '${isMe ? '(Moi) ' : ''}${player.name}',
              overflow: TextOverflow.ellipsis,
              style: GoogleFonts.spaceMono(
                color: Colors.white,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          if (player.isOrganizer)
            const Padding(
              padding: EdgeInsets.only(right: 10),
              child: Icon(Icons.star, color: Colors.white),
            ),
          if (widget.session.isOrganizer && !player.isOrganizer)
            Tooltip(
              message: 'Exclure ce joueur',
              child: SizedBox(
                width: 40,
                height: 40,
                child: OutlinedButton(
                  key: ValueKey('kick-${player.playerId}'),
                  onPressed: () => _service.kickPlayer(
                    widget.session.roomId,
                    player.playerId,
                  ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    backgroundColor: const Color(0xFFF72585),
                    padding: EdgeInsets.zero,
                    side: const BorderSide(color: Colors.black, width: 3),
                    shape: const RoundedRectangleBorder(),
                  ),
                  child: const Icon(Icons.close, size: 20),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _emptyCard() => Container(
    decoration: BoxDecoration(
      color: const Color(0x4D141428),
      border: Border.all(color: Colors.white70, width: 3),
    ),
  );

  Widget _sidePanel() => Column(
    children: [
      Expanded(
        flex: 2,
        child: _glassPanel(
          Image.asset(
            'assets/background-images/spaceship.gif',
            fit: BoxFit.contain,
          ),
        ),
      ),
      const SizedBox(height: 10),
      Expanded(
        flex: 4,
        child: _glassPanel(
          Center(
            child: Text(
              'CLAVARDAGE',
              style: GoogleFonts.pressStart2p(color: Colors.white, fontSize: 13),
            ),
          ),
        ),
      ),
    ],
  );

  Widget _glassPanel(Widget child) => Container(
    width: double.infinity,
    decoration: BoxDecoration(
      color: const Color(0x99141428),
      border: Border.all(color: const Color(0x66636463), width: 2),
      borderRadius: BorderRadius.circular(10),
      boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 20)],
    ),
    child: child,
  );

  ButtonStyle _actionStyle() => OutlinedButton.styleFrom(
    foregroundColor: Colors.white,
    disabledForegroundColor: Colors.white70,
    backgroundColor: AppTheme.purple,
    disabledBackgroundColor: Colors.grey.withValues(alpha: 0.7),
    minimumSize: const Size(250, 50),
    side: const BorderSide(color: Colors.black, width: 3),
    shape: const RoundedRectangleBorder(),
    textStyle: GoogleFonts.spaceMono(fontWeight: FontWeight.bold),
  );
}
