import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../auth/account_avatar.dart';
import '../auth/auth_scope.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../character/character_game_service.dart';
import '../chat/active_room.dart';
import 'virtual_player_dialog.dart';
import 'waiting_player.dart';
import 'waiting_room_service.dart';

class WaitingRoomPage extends StatefulWidget {
  const WaitingRoomPage({required this.session, this.service, super.key});

  final GameSession session;
  final WaitingRoomService? service;

  @override
  State<WaitingRoomPage> createState() => _WaitingRoomPageState();
}

class _WaitingRoomPageState extends State<WaitingRoomPage> {
  late final _service = widget.service ?? WaitingRoomService();
  final _subscriptions = <StreamSubscription<dynamic>>[];
  List<WaitingPlayer> _players = const [];
  String? _alert;
  bool _showingForcedDeparture = false;
  bool _left = false;
  late final _room = ActiveRoomInfo(
    roomId: widget.session.roomId,
    playerName: widget.session.playerName,
  );

  @override
  void initState() {
    super.initState();
    // After this frame: ChatShell listens to ActiveRoom, and notifying it
    // while the tree is building fails the rebuild, which left the Partie
    // channel unmounted (and its messages lost) until something else
    // rebuilt the drawer.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ActiveRoom.instance.current.value = _room;
    });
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
      if (mounted) {
        setState(() => _alert = AppLocalizations.of(context).roomLoadError);
      }
    });
  }

  @override
  void dispose() {
    // Any way out of this page (Retour, Back gesture, logout, a forced
    // departure) leaves the room; quitting a room already left is harmless.
    _leave();
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _service.dispose();
    // Deferred for the same reason (the tree is locked during dispose), and
    // only if no other room or a logout has replaced this one meanwhile.
    final current = ActiveRoom.instance.current;
    final room = _room;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (identical(current.value, room)) current.value = null;
    });
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return GameSelectionScaffold(
      title: AppLocalizations.of(context).waitingTitle,
      alertMessage: _alert,
      onBack: _leave,
      confirmBack: _confirmExit,
      popToRootOnBack: true,
      onLogout: _logout,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth >= 700;
          final players = _playersPanel(palette);
          final side = _sidePanel(palette);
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

  void _leave() {
    if (_left) return;
    _left = true;
    _service.quit(widget.session.roomId);
  }

  // Same question as the heavy wait page. Leave the room while the socket is
  // still open: logging out closes it.
  Future<void> _logout() async {
    final auth = AuthScope.of(context);
    final confirmed = await showPixelConfirmation(
      context,
      message: AppLocalizations.of(context).confirmLogoutWaitingMessage,
    );
    if (!confirmed || !mounted) return;
    _leave();
    auth.logout();
  }

  Future<bool> _confirmExit() async {
    return showPixelConfirmation(
      context,
      message: AppLocalizations.of(context).confirmExitWaitingMessage,
    );
  }

  Future<void> _showForcedDeparture(String message) async {
    if (_showingForcedDeparture) return;
    _showingForcedDeparture = true;
    await showPixelError(context, message: message);
    if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
  }

  Widget _playersPanel(AppPalette palette) {
    final l10n = AppLocalizations.of(context);
    return Column(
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
                : _emptyCard(palette),
          ),
        ),
        if (widget.session.isOrganizer)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 12,
              runSpacing: 12,
              children: [
                OutlinedButton.icon(
                  onPressed: null,
                  icon: const Icon(Icons.play_arrow),
                  label: Text(l10n.startGameButton),
                  style: _actionStyle(),
                ),
                OutlinedButton.icon(
                  key: const ValueKey('add-bot'),
                  onPressed: _players.length < widget.session.maxPlayers
                      ? _addBot
                      : null,
                  icon: const Icon(Icons.smart_toy),
                  label: Text(l10n.addVirtualPlayerButton),
                  style: _actionStyle(),
                ),
              ],
            ),
          ),
      ],
    );
  }

  Future<void> _addBot() async {
    final profile = await showVirtualPlayerForm(context);
    if (profile != null && mounted) {
      _service.addBot(widget.session.roomId, profile);
    }
  }

  /// A human shows its account (3.4.1.4) and, as a badge, the character it
  /// picked (3.5.6.14 keeps those unique per room). A virtual player has no
  /// account: its character is all there is.
  Widget _playerAvatar(WaitingPlayer player) {
    final account = accountAvatarImage(player.accountAvatar);
    Widget framed(Widget child) => Container(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: Colors.black, width: 2),
      ),
      child: child,
    );
    return SizedBox(
      width: 54,
      height: double.infinity,
      child: account == null
          ? framed(Image.asset(player.avatarPath, fit: BoxFit.cover))
          : Stack(
              clipBehavior: Clip.none,
              fit: StackFit.expand,
              children: [
                framed(
                  Image(
                    key: ValueKey('account-avatar-${player.playerId}'),
                    image: account,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const Icon(Icons.person, color: Colors.black54),
                  ),
                ),
                Positioned(
                  // Inside the card's bottom edge, as on the heavy client.
                  right: -8,
                  bottom: 2,
                  child: Semantics(
                    label: AppLocalizations.of(context).characterAvatarLabel,
                    image: true,
                    child: CircleAvatar(
                      key: ValueKey('character-avatar-${player.playerId}'),
                      radius: 13,
                      backgroundColor: Colors.black,
                      child: CircleAvatar(
                        radius: 11,
                        backgroundColor: Colors.white,
                        backgroundImage: AssetImage(player.avatarPath),
                      ),
                    ),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _playerCard(WaitingPlayer player) {
    final isMe =
        player.playerId == widget.session.playerId ||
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
          _playerAvatar(player),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              '${isMe ? AppLocalizations.of(context).mePrefix : ''}${player.name}',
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
              message: AppLocalizations.of(context).kickPlayerTooltip,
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

  Widget _emptyCard(AppPalette palette) => Container(
    decoration: BoxDecoration(
      color: palette.glassBase.withValues(alpha: 0.3),
      border: Border.all(
        color: palette.glassBorder.withValues(alpha: 0.7),
        width: 3,
      ),
    ),
  );

  Widget _sidePanel(AppPalette palette) => _glassPanel(
    palette,
    Image.asset('assets/background-images/spaceship.gif', fit: BoxFit.contain),
  );

  Widget _glassPanel(AppPalette palette, Widget child) => Container(
    width: double.infinity,
    decoration: BoxDecoration(
      color: palette.glassBase.withValues(alpha: 0.6),
      border: Border.all(
        color: palette.glassBorder.withValues(alpha: 0.4),
        width: 2,
      ),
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
