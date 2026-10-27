import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../auth/auth_scope.dart';
import '../tutorial/tutorial_controller.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import 'active_room.dart';
import 'chat_panel.dart';
import 'general_chat_session.dart';
import 'reactions.dart';
import 'shake_detector.dart';

enum _ChatChannel { general, party }

const _tabSize = 56.0;
const _panelWidth = 380.0;
const _totalDrawerWidth = _tabSize + _panelWidth;

/// Global slide-out chat drawer, mirroring heavy_client's `ChatShellComponent`.
/// Mounted once above the whole app (see `InvasionApp.builder`) so it stays
/// visible across every screen, not just the waiting room.
class ChatShell extends StatefulWidget {
  const ChatShell({required this.session, super.key});

  final GeneralChatSession session;

  @override
  State<ChatShell> createState() => _ChatShellState();
}

class _ChatShellState extends State<ChatShell> {
  bool _isExpanded = false;
  _ChatChannel _activeChannel = _ChatChannel.general;
  String _selectedReaction = kReactions.first;
  late final ShakeDetector _shakeDetector;
  final _partyChatKey = GlobalKey<ChatPanelState>();

  // Not a GlobalKey: the general panel is rebuilt under `ObjectKey(service)`
  // on reconnect, which a GlobalKey doesn't survive. Tracked via
  // ChatPanel.onMount/onUnmount instead — see that field's doc comment.
  ChatPanelState? _generalChatState;

  @override
  void initState() {
    super.initState();
    // Selectable and shake-able "à tout moment" per 2.4 — not gated on
    // being in a partie, since Général is usable on its own too.
    _shakeDetector = ShakeDetector()..start(_handleShake);
  }

  @override
  void dispose() {
    _shakeDetector.stop();
    super.dispose();
  }

  void _onGeneralChatMount(ChatPanelState state) => _generalChatState = state;

  void _onGeneralChatUnmount(ChatPanelState state) {
    // Guards against dispose-after-recreate ordering: only clear the
    // reference if it's still pointing at the instance being torn down,
    // never a newer instance that already replaced it.
    if (identical(_generalChatState, state)) _generalChatState = null;
  }

  void _handleShake(ShakeDirection direction) {
    final room = ActiveRoom.instance.current.value;
    final activeChannel = room == null ? _ChatChannel.general : _activeChannel;
    final chat = activeChannel == _ChatChannel.party
        ? _partyChatKey.currentState
        : _generalChatState;
    if (chat == null) return;
    if (direction == ShakeDirection.vertical) {
      chat.sendReaction(_selectedReaction);
    } else {
      chat.resendLastMessage();
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.session,
    builder: (context, _) => ValueListenableBuilder<ActiveRoomInfo?>(
      valueListenable: ActiveRoom.instance.current,
      builder: (context, room, _) {
        final activeChannel = room == null
            ? _ChatChannel.general
            : _activeChannel;
        return _buildDrawer(context, room, activeChannel);
      },
    ),
  );

  Widget _buildDrawer(
    BuildContext context,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
  ) {
    final media = MediaQuery.of(context);
    final keyboardHeight = media.viewInsets.bottom;
    final visibleHeight =
        media.size.height - keyboardHeight - media.padding.top - 16;
    final panelHeight = math.min(
      (media.size.height * 0.65).clamp(280.0, 620.0),
      math.max(160.0, visibleHeight),
    );
    const closedFraction = _panelWidth / _totalDrawerWidth;
    final palette = AppPalette.of(context);
    // Held open while the tutorial shows it; the player's own choice is
    // back as soon as it moves on.
    final expanded =
        _isExpanded ||
        (TutorialScope.maybeOf(context)?.step?.opensChat ?? false);

    return Material(
      type: MaterialType.transparency,
      child: AnimatedPadding(
        duration: const Duration(milliseconds: 120),
        padding: EdgeInsets.only(
          top: media.padding.top,
          bottom: keyboardHeight,
        ),
        child: Align(
          alignment: Alignment.centerRight,
          child: AnimatedSlide(
            duration: const Duration(milliseconds: 320),
            curve: const Cubic(0.22, 1, 0.36, 1),
            offset: expanded ? Offset.zero : const Offset(closedFraction, 0),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                TutorialTarget(
                  spot: TutorialSpot.chatToggle,
                  child: _toggleTab(expanded),
                ),
                _panel(palette, panelHeight, room, activeChannel),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _toggleTab(bool expanded) => GestureDetector(
    key: const ValueKey('chat-toggle'),
    onTap: () => setState(() => _isExpanded = !_isExpanded),
    child: Container(
      width: _tabSize,
      height: _tabSize,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: expanded ? AppTheme.darkBlue : AppTheme.purple,
        border: Border.all(color: Colors.black, width: 3),
        boxShadow: const [
          BoxShadow(color: Colors.black, offset: Offset(-3, 3)),
        ],
      ),
      child: Icon(
        expanded ? Icons.chevron_right : Icons.forum,
        color: Colors.white,
      ),
    ),
  );

  Widget _panel(
    AppPalette palette,
    double height,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
  ) => Container(
    width: _panelWidth,
    height: height,
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: palette.glassBase.withValues(alpha: 0.75),
      border: Border.all(
        color: palette.glassBorder.withValues(alpha: 0.4),
        width: 2,
      ),
      borderRadius: const BorderRadius.only(
        topLeft: Radius.circular(10),
        bottomLeft: Radius.circular(10),
      ),
      boxShadow: const [
        BoxShadow(color: Colors.black45, blurRadius: 20, offset: Offset(-4, 4)),
      ],
    ),
    child: Column(
      children: [
        _header(palette, room, activeChannel),
        // Selectable "à tout moment" per 2.4 — shown for every channel,
        // not just Partie, since it's not tied to any one chat's content.
        _reactionPicker(),
        Expanded(child: _channelView(room, activeChannel)),
      ],
    ),
  );

  Widget _header(
    AppPalette palette,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
  ) {
    final l10n = AppLocalizations.of(context);
    if (room == null) {
      return TutorialTarget(
        spot: TutorialSpot.chatGeneral,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
          decoration: BoxDecoration(
            color: Colors.black.withValues(alpha: 0.12),
            border: Border(
              bottom: BorderSide(
                color: palette.glassBorder.withValues(alpha: 0.3),
              ),
            ),
          ),
          child: Row(
            children: [
              const Icon(Icons.public, color: AppTheme.accentCool, size: 18),
              const SizedBox(width: 6),
              Text(
                l10n.generalChannel,
                style: GoogleFonts.spaceMono(
                  color: palette.onBackground,
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                ),
              ),
            ],
          ),
        ),
      );
    }
    return Container(
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.12),
        border: Border(
          bottom: BorderSide(color: palette.glassBorder.withValues(alpha: 0.3)),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: _channelTab(
              palette,
              _ChatChannel.general,
              Icons.public,
              l10n.generalChannel,
              activeChannel,
            ),
          ),
          Expanded(
            child: _channelTab(
              palette,
              _ChatChannel.party,
              Icons.groups,
              l10n.partyChannel,
              activeChannel,
            ),
          ),
        ],
      ),
    );
  }

  Widget _channelTab(
    AppPalette palette,
    _ChatChannel channel,
    IconData icon,
    String label,
    _ChatChannel activeChannel,
  ) {
    final active = activeChannel == channel;
    final color = active ? palette.onBackground : palette.onBackgroundMuted;
    return InkWell(
      onTap: () {
        // The hidden channel's field would otherwise keep the keyboard, and
        // what is typed would go to the channel no longer shown.
        FocusManager.instance.primaryFocus?.unfocus();
        setState(() => _activeChannel = channel);
      },
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          border: Border(
            bottom: BorderSide(
              color: active ? AppTheme.accentCool : Colors.transparent,
              width: 2,
            ),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: color),
            const SizedBox(width: 6),
            Text(
              label,
              style: GoogleFonts.spaceMono(
                fontSize: 12,
                fontWeight: FontWeight.bold,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _chatErrorMessage(ChatSessionErrorCode code) {
    final l10n = AppLocalizations.of(context);
    return switch (code) {
      ChatSessionErrorCode.sessionUnavailable =>
        l10n.chatErrorSessionUnavailable,
      ChatSessionErrorCode.disconnected => l10n.chatErrorDisconnected,
      ChatSessionErrorCode.connectFailed => l10n.chatErrorConnectFailed,
      ChatSessionErrorCode.joinRejected => l10n.chatErrorJoinRejected,
      ChatSessionErrorCode.connectRetryFailed =>
        l10n.chatErrorConnectRetryFailed,
      ChatSessionErrorCode.notResponding => l10n.chatErrorNotResponding,
    };
  }

  Widget _channelView(ActiveRoomInfo? room, _ChatChannel activeChannel) {
    return Stack(
      children: [
        Positioned.fill(
          child: Offstage(
            offstage: room != null && activeChannel != _ChatChannel.general,
            child: Column(
              children: [
                if (!widget.session.joined)
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: Column(
                      children: [
                        Text(
                          widget.session.error == null
                              ? AppLocalizations.of(context).connectingToChat
                              : _chatErrorMessage(widget.session.error!),
                          style: const TextStyle(fontSize: 12),
                          textAlign: TextAlign.center,
                        ),
                        if (widget.session.error != null)
                          TextButton(
                            onPressed: widget.session.retry,
                            child: Text(
                              AppLocalizations.of(context).retryButton,
                            ),
                          ),
                      ],
                    ),
                  ),
                if (widget.session.chat case final service?)
                  Expanded(
                    key: const ValueKey('general-chat-panel'),
                    child: ChatPanel(
                      key: ObjectKey(service),
                      roomId: generalChannelId,
                      playerName: widget.session.username ?? '',
                      playerAvatar: AuthScope.of(context).user?.displayAvatar,
                      service: service,
                      enabled: widget.session.canSend,
                      onMount: _onGeneralChatMount,
                      onUnmount: _onGeneralChatUnmount,
                    ),
                  ),
              ],
            ),
          ),
        ),
        if (room != null)
          Positioned.fill(
            child: Offstage(
              offstage: activeChannel != _ChatChannel.party,
              child: ChatPanel(
                key: _partyChatKey,
                roomId: room.roomId,
                playerName: room.playerName,
                playerAvatar: AuthScope.of(context).user?.displayAvatar,
              ),
            ),
          ),
      ],
    );
  }

  Widget _reactionPicker() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: Colors.white10)),
    ),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [for (final emoji in kReactions) _reactionButton(emoji)],
    ),
  );

  Widget _reactionButton(String emoji) {
    final selected = emoji == _selectedReaction;
    return GestureDetector(
      onTap: () => setState(() => _selectedReaction = emoji),
      child: Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: selected
              ? AppTheme.midBlue.withValues(alpha: 0.4)
              : Colors.transparent,
          border: Border.all(
            color: selected ? AppTheme.accentCool : Colors.transparent,
            width: 2,
          ),
        ),
        child: Text(emoji, style: const TextStyle(fontSize: 20)),
      ),
    );
  }
}
