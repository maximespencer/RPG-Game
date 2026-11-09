import 'dart:async';
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../auth/account_avatar.dart';
import '../auth/auth_scope.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../account/account_page.dart';
import '../character/character_game_service.dart';
import '../chat/active_room.dart';
import '../game/data/game_models.dart';
import '../game/game_page.dart';
import '../game/game_session_controller.dart';
import '../home/home_page.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import 'virtual_player_dialog.dart';
import 'waiting_player.dart';
import 'waiting_room_service.dart';
import '../boutique/name_effect_text.dart';

class WaitingRoomPage extends StatefulWidget {
  const WaitingRoomPage({
    required this.session,
    this.service,
    this.preview = false,
    super.key,
  });

  final GameSession session;
  final WaitingRoomService? service;

  /// The tutorial's look at the page (SRS 3.10.1.8): no room channel in the
  /// chat, and the back button is left to the tutorial.
  final bool preview;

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
  bool _dropInDropOut = false;
  bool _enteringGame = false;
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
      if (mounted && !widget.preview) ActiveRoom.instance.current.value = _room;
    });
    _subscriptions.add(
      _service.players.listen((players) {
        if (mounted) setState(() => _players = players);
      }),
    );
    _subscriptions.add(_service.gameInitializations.listen(_enterGame));
    _subscriptions.add(
      _service.dropInDropOut.listen((enabled) {
        if (mounted) setState(() => _dropInDropOut = enabled);
      }),
    );
    _subscriptions.add(
      _service.messages.listen((message) {
        if (mounted) setState(() => _alert = _waitingMessage(message));
      }),
    );
    _subscriptions.add(
      _service.kickedPlayers.listen((_) {
        if (mounted) {
          _showForcedDeparture(
            AppLocalizations.of(context).waitingKickedMessage,
          );
        }
      }),
    );
    _subscriptions.add(
      _service.organizerDepartures.listen((_) {
        if (!mounted || widget.session.isOrganizer) return;
        _showForcedDeparture(
          AppLocalizations.of(context).waitingOrganizerLeftMessage,
        );
      }),
    );
    _service.start(widget.session.roomId).catchError((_) {
      if (mounted) {
        setState(() => _alert = AppLocalizations.of(context).roomLoadError);
      }
    });
  }

  String _waitingMessage(WaitingRoomMessage message) {
    final l10n = AppLocalizations.of(context);
    return switch (message.code) {
      WaitingRoomMessageCode.serverError => l10n.serverErrorMessage,
      WaitingRoomMessageCode.invalidGameInitialization =>
        l10n.invalidGameInitialization(message.details ?? ''),
    };
  }

  @override
  void dispose() {
    // Any way out of this page (Retour, Back gesture, logout, a forced
    // departure) leaves the room; quitting a room already left is harmless.
    if (!_enteringGame) _leave();
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _service.dispose();
    // Deferred for the same reason (the tree is locked during dispose), and
    // only if no other room (the game page's, a new waiting room) or a logout
    // has replaced this one meanwhile.
    if (!_enteringGame) {
      final current = ActiveRoom.instance.current;
      final room = _room;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (identical(current.value, room)) current.value = null;
      });
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return GameSelectionScaffold(
      title: AppLocalizations.of(context).waitingTitle,
      frostedHeader: true,
      alertMessage: _alert,
      onBack: widget.preview ? null : _leave,
      confirmBack: widget.preview ? null : _confirmExit,
      popToRootOnBack: true,
      onOpenProfile: () => _openAccount(AccountTab.profile),
      onOpenSettings: () => _openAccount(AccountTab.preferences),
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
    if (_left || _enteringGame) return;
    _left = true;
    _service.quit(widget.session.roomId);
  }

  void _enterGame(GameStateSnapshot game) {
    if (!mounted || _enteringGame || game.roomId != widget.session.roomId) {
      return;
    }
    if (game.playerById(widget.session.playerId) == null) {
      setState(
        () => _alert = AppLocalizations.of(context).waitingPlayerMissingError,
      );
      return;
    }
    _enteringGame = true;
    // Install gameplay listeners before navigating. The server starts the
    // first transition immediately after gameInitialization, so waiting until
    // GamePage.initState would leave a race where early events are lost.
    final controller = GameSessionController(
      initialGame: game,
      playerId: widget.session.playerId,
      socket: _service.socket,
    );
    unawaited(controller.start());
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(
        builder: (_) => GamePage(
          game: game,
          playerId: widget.session.playerId,
          socket: _service.socket,
          controller: controller,
        ),
      ),
    );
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

  Future<void> _openAccount(AccountTab tab) async {
    final confirmed = await showPixelConfirmation(
      context,
      message: AppLocalizations.of(context).confirmLogoutWaitingMessage,
    );
    if (!confirmed || !mounted) return;
    _leave();
    await Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => AccountPage(initialTab: tab)),
    );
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
    if (!mounted) return;
    // The server has already removed every participant from the deleted room.
    // Replace the whole flow explicitly, like the heavy client's navigation
    // to `/`, instead of relying on what happens to be the first route.
    _left = true;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute<void>(builder: (_) => const HomePage()),
      (_) => false,
    );
  }

  Widget _playersPanel(AppPalette palette) {
    final content = Column(
      children: [
        Expanded(
          child: TutorialTarget(
            spot: TutorialSpot.waitingPlayers,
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
        ),
        // Lit by the tutorial's launch step: everything the organizer
        // sets before the start, then the start itself.
        TutorialTarget(
          spot: TutorialSpot.waitingControls,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: _waitingControls(palette),
          ),
        ),
      ],
    );
    return palette.isOrbital ? _glassPanel(palette, content) : content;
  }

  Widget _waitingControls(AppPalette palette) {
    final l10n = AppLocalizations.of(context);
    final controls = Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.session.isOrganizer) ...[
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 12,
              runSpacing: 12,
              children: [
                OutlinedButton.icon(
                  key: const ValueKey('start-game'),
                  onPressed: _canStart ? _startGame : null,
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
            const SizedBox(height: 12),
          ],
          Center(child: _dropInDropOutRow()),
        ],
      ),
    );
    return palette.isOrbital
        ? _glassPanel(palette, controls, opacity: 0.24)
        : controls;
  }

  // Organizer: a checkbox, as on the heavy wait page. Everyone else: the state.
  Widget _dropInDropOutRow() {
    final l10n = AppLocalizations.of(context);
    final palette = AppPalette.of(context);
    final style = GoogleFonts.spaceMono(
      color: palette.onBackground,
      fontWeight: FontWeight.bold,
    );
    if (!widget.session.isOrganizer) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Text(
          _dropInDropOut ? l10n.dropInDropOutOn : l10n.dropInDropOutOff,
          key: const ValueKey('drop-in-status'),
          style: style,
        ),
      );
    }
    return Tooltip(
      message: l10n.dropInDropOutHint,
      child: InkWell(
        onTap: () => _setDropInDropOut(!_dropInDropOut),
        child: Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Checkbox(
                key: const ValueKey('drop-in-toggle'),
                value: _dropInDropOut,
                onChanged: (value) => _setDropInDropOut(value ?? false),
                activeColor: AppPalette.of(context).action,
                side: BorderSide(
                  color: palette.isOrbital ? palette.outline : Colors.white,
                  width: 2,
                ),
              ),
              Text(l10n.dropInDropOutLabel, style: style),
            ],
          ),
        ),
      ),
    );
  }

  // The box follows the server's answer, not the tap.
  void _setDropInDropOut(bool enabled) =>
      _service.setDropInDropOut(widget.session.roomId, enabled);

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
        border: Border.all(color: AppPalette.of(context).outline, width: 2),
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

  bool get _canStart {
    if (!widget.session.isOrganizer || _players.length < 2) return false;
    final isCtf = widget.session.gameMode == GameMode.ctf.wireValue;
    return !isCtf || _players.length.isEven;
  }

  void _startGame() => _service.startGame(widget.session.roomId);

  Widget _playerCard(WaitingPlayer player) {
    final isMe =
        player.playerId == widget.session.playerId ||
        player.name == widget.session.playerName;
    final nameStyle = GoogleFonts.spaceMono(
      color: Colors.white,
      fontWeight: FontWeight.bold,
    );
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: isMe
            ? AppPalette.of(context).actionStrong
            : AppPalette.of(context).primary,
        border: Border.all(color: AppPalette.of(context).outline, width: 3),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : Colors.black,
            offset: Offset(3, 3),
          ),
        ],
      ),
      child: Row(
        children: [
          _playerAvatar(player),
          const SizedBox(width: 10),
          Expanded(
            // The name effect sits on the name alone: Flexible lets it keep
            // to its text instead of stretching across the card.
            child: Row(
              children: [
                if (isMe)
                  Text(AppLocalizations.of(context).mePrefix, style: nameStyle),
                Flexible(
                  child: NameEffectText(
                    player.name,
                    itemId: player.accountNameColor,
                    overflow: TextOverflow.ellipsis,
                    style: nameStyle,
                  ),
                ),
              ],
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
                    side: BorderSide(
                      color: AppPalette.of(context).outline,
                      width: 3,
                    ),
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
      color: palette.glassBase.withValues(
        alpha: palette.isOrbital ? 0.24 : 0.3,
      ),
      border: Border.all(color: palette.panelStroke(0.7), width: 3),
    ),
  );

  Widget _sidePanel(AppPalette palette) => _glassPanel(
    palette,
    Image.asset('assets/background-images/spaceship.gif', fit: BoxFit.contain),
  );

  Widget _glassPanel(
    AppPalette palette,
    Widget child, {
    double opacity = 0.6,
  }) => Container(
    width: double.infinity,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(10),
      boxShadow: [
        BoxShadow(
          color: palette.isOrbital ? palette.shadow : Colors.black45,
          blurRadius: 20,
        ),
      ],
    ),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(10),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
        child: Container(
          decoration: BoxDecoration(
            color: palette.glassBase.withValues(alpha: opacity),
            border: Border.all(color: palette.panelStroke(0.4), width: 2),
            borderRadius: BorderRadius.circular(10),
          ),
          child: child,
        ),
      ),
    ),
  );

  ButtonStyle _actionStyle() => OutlinedButton.styleFrom(
    foregroundColor: Colors.white,
    disabledForegroundColor: Colors.white70,
    backgroundColor: AppPalette.of(context).action,
    disabledBackgroundColor: Colors.grey.withValues(alpha: 0.7),
    minimumSize: const Size(250, 50),
    side: BorderSide(color: AppPalette.of(context).outline, width: 3),
    shape: const RoundedRectangleBorder(),
    textStyle: GoogleFonts.spaceMono(fontWeight: FontWeight.bold),
  );
}
