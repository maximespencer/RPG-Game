import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../auth/auth_scope.dart';
import 'active_room.dart';
import 'chat_panel.dart';
import 'general_chat_session.dart';
import 'reactions.dart';
import 'shake_detector.dart';
import 'user_chat_channels.dart';

enum _ChatChannel { general, party }

const _tabSize = 56.0;
const _panelWidth = 620.0;
const _channelSidebarWidth = 190.0;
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
  ChatPanelState? _partyChatState;
  ChatPanelState? _userChatState;
  late final UserChatChannels _userChannels;
  final _channelFilter = TextEditingController();
  final _channelScroll = ScrollController();
  final _newChannelName = TextEditingController();
  String? _selectedUserChannelId;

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
    _userChannels = UserChatChannels()..addListener(_reconcileSelectedChannel);
  }

  @override
  void dispose() {
    _shakeDetector.stop();
    _channelFilter.dispose();
    _channelScroll.dispose();
    _newChannelName.dispose();
    _userChannels.removeListener(_reconcileSelectedChannel);
    _userChannels.dispose();
    super.dispose();
  }

  void _onGeneralChatMount(ChatPanelState state) => _generalChatState = state;

  void _reconcileSelectedChannel() {
    final selectedId = _selectedUserChannelId;
    if (selectedId == null ||
        _userChannels.channels.any(
          (channel) => channel.id == selectedId && channel.isMember,
        )) {
      return;
    }
    if (!mounted) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _selectedUserChannelId = null;
      _activeChannel = _ChatChannel.general;
    });
  }

  void _onGeneralChatUnmount(ChatPanelState state) {
    // Guards against dispose-after-recreate ordering: only clear the
    // reference if it's still pointing at the instance being torn down,
    // never a newer instance that already replaced it.
    if (identical(_generalChatState, state)) _generalChatState = null;
  }

  void _onPartyChatMount(ChatPanelState state) => _partyChatState = state;

  void _onPartyChatUnmount(ChatPanelState state) {
    if (identical(_partyChatState, state)) _partyChatState = null;
  }

  void _onUserChatMount(ChatPanelState state) => _userChatState = state;

  void _onUserChatUnmount(ChatPanelState state) {
    if (identical(_userChatState, state)) _userChatState = null;
  }

  void _handleShake(ShakeDirection direction) {
    final room = ActiveRoom.instance.current.value;
    final activeChannel = room == null ? _ChatChannel.general : _activeChannel;
    final chat = _selectedUserChannelId != null
        ? _userChatState
        : activeChannel == _ChatChannel.party
        ? _partyChatState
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
        if (widget.session.joined) _userChannels.start();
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
            offset: _isExpanded ? Offset.zero : const Offset(closedFraction, 0),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                _toggleTab(),
                _panel(palette, panelHeight, room, activeChannel),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _toggleTab() => GestureDetector(
    key: const ValueKey('chat-toggle'),
    onTap: () => setState(() => _isExpanded = !_isExpanded),
    child: Container(
      width: _tabSize,
      height: _tabSize,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: _isExpanded ? AppTheme.darkBlue : AppTheme.purple,
        border: Border.all(color: Colors.black, width: 3),
        boxShadow: const [
          BoxShadow(color: Colors.black, offset: Offset(-3, 3)),
        ],
      ),
      child: Icon(
        _isExpanded ? Icons.chevron_right : Icons.forum,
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
    child: ListenableBuilder(
      listenable: _userChannels,
      builder: (_, _) => Row(
        children: [
          SizedBox(
            width: _channelSidebarWidth,
            child: _channelSidebar(palette, room),
          ),
          Expanded(
            child: Column(
              children: [
                _header(palette, room, activeChannel),
                _reactionPicker(),
                Expanded(child: _channelView(room, activeChannel)),
              ],
            ),
          ),
        ],
      ),
    ),
  );

  Widget _channelSidebar(AppPalette palette, ActiveRoomInfo? room) => Container(
    decoration: BoxDecoration(
      color: Colors.black.withValues(alpha: 0.22),
      border: Border(
        right: BorderSide(color: palette.glassBorder.withValues(alpha: 0.25)),
      ),
    ),
    child: Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(8),
          child: SizedBox(
            height: 32,
            child: TextField(
              controller: _channelFilter,
              style: const TextStyle(fontSize: 12),
              decoration: InputDecoration(
                hintText: AppLocalizations.of(context).chatSearchChannels,
                prefixIcon: Icon(Icons.search, size: 17),
                prefixIconConstraints: BoxConstraints(minWidth: 34),
                contentPadding: EdgeInsets.symmetric(horizontal: 8),
                border: OutlineInputBorder(),
              ),
              onChanged: (value) {
                setState(() {});
                _userChannels.list(value);
              },
            ),
          ),
        ),
        Divider(height: 1, color: palette.glassBorder.withValues(alpha: 0.2)),
        Expanded(
          child: ScrollbarTheme(
            data: ScrollbarThemeData(
              thumbColor: WidgetStateProperty.resolveWith(
                (states) =>
                    states.contains(WidgetState.hovered) ||
                        states.contains(WidgetState.dragged)
                    ? palette.onBackground
                    : palette.onBackgroundMuted,
              ),
              trackColor: WidgetStatePropertyAll(
                palette.onBackground.withValues(alpha: 0.08),
              ),
              trackBorderColor: WidgetStatePropertyAll(
                palette.glassBorder.withValues(alpha: 0.18),
              ),
            ),
            child: RawScrollbar(
              controller: _channelScroll,
              thumbVisibility: true,
              trackVisibility: true,
              thickness: 6,
              radius: const Radius.circular(8),
              child: ListView(
                controller: _channelScroll,
                padding: const EdgeInsets.fromLTRB(8, 8, 14, 8),
                children: [
                  _sidebarChannel(
                    palette,
                    Icons.public,
                    AppLocalizations.of(context).generalChannel,
                    _selectedUserChannelId == null &&
                        _activeChannel == _ChatChannel.general,
                    () => setState(() {
                      _selectedUserChannelId = null;
                      _activeChannel = _ChatChannel.general;
                    }),
                  ),
                  if (room != null)
                    _sidebarChannel(
                      palette,
                      Icons.groups,
                      AppLocalizations.of(context).partyChannel,
                      _selectedUserChannelId == null &&
                          _activeChannel == _ChatChannel.party,
                      () => setState(() {
                        _selectedUserChannelId = null;
                        _activeChannel = _ChatChannel.party;
                      }),
                    ),
                  if (_visibleChannels(member: true).isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(8, 14, 8, 5),
                      child: Text(
                        AppLocalizations.of(context).chatMyChannels,
                        style: GoogleFonts.spaceMono(
                          fontSize: 10,
                          color: palette.onBackgroundMuted,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  for (final channel in _visibleChannels(member: true))
                    _userChannelRow(
                      palette: palette,
                      channel: channel,
                      active: _selectedUserChannelId == channel.id,
                    ),
                  if (_visibleChannels(member: false).isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(8, 14, 8, 5),
                      child: Text(
                        AppLocalizations.of(context).chatAvailableChannels,
                        style: GoogleFonts.spaceMono(
                          fontSize: 10,
                          color: palette.onBackgroundMuted,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  for (final channel in _visibleChannels(member: false))
                    _availableChannelRow(palette, channel),
                ],
              ),
            ),
          ),
        ),
        if (_userChannels.lastError != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Text(
              _userChannels.lastError?.endsWith('nameTaken') == true
                  ? AppLocalizations.of(context).chatChannelNameTaken
                  : AppLocalizations.of(context).chatChannelManagementError,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Colors.redAccent, fontSize: 10),
            ),
          ),
        Divider(height: 1, color: palette.glassBorder.withValues(alpha: 0.2)),
        Padding(
          padding: const EdgeInsets.all(8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                AppLocalizations.of(context).chatCreateChannel,
                style: GoogleFonts.spaceMono(
                  fontSize: 10,
                  color: palette.onBackgroundMuted,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 6),
              SizedBox(
                height: 34,
                child: TextField(
                  controller: _newChannelName,
                  maxLength: 50,
                  style: const TextStyle(fontSize: 12),
                  decoration: InputDecoration(
                    hintText: AppLocalizations.of(context).chatChannelName,
                    counterText: '',
                    filled: true,
                    fillColor: Color(0x1A000000),
                    contentPadding: EdgeInsets.symmetric(horizontal: 8),
                    enabledBorder: OutlineInputBorder(
                      borderSide: BorderSide(color: Color(0x406B6B69)),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderSide: BorderSide(color: Color(0x806B6B69)),
                    ),
                  ),
                  onChanged: (_) => setState(() {}),
                  onSubmitted: (_) => _createChannel(),
                ),
              ),
              const SizedBox(height: 6),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(32),
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  textStyle: GoogleFonts.spaceMono(fontSize: 11),
                  foregroundColor: palette.onBackgroundMuted,
                  backgroundColor: palette.onBackground.withValues(
                    alpha: 0.025,
                  ),
                  side: BorderSide(
                    color: palette.glassBorder.withValues(alpha: 0.24),
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(5),
                  ),
                ),
                icon: const Icon(Icons.add, size: 16),
                label: Text(AppLocalizations.of(context).chatCreateButton),
                onPressed: _newChannelName.text.trim().isEmpty
                    ? null
                    : _createChannel,
              ),
            ],
          ),
        ),
      ],
    ),
  );

  List<UserChatChannel> _visibleChannels({required bool member}) {
    final filter = _channelFilter.text.trim().toLowerCase();
    return _userChannels.channels
        .where(
          (channel) =>
              channel.isMember == member &&
              channel.name.toLowerCase().contains(filter),
        )
        .toList();
  }

  void _createChannel() {
    final name = _newChannelName.text.trim();
    if (name.isEmpty) return;
    _userChannels.create(name);
    _newChannelName.clear();
  }

  Widget _userChannelRow({
    required AppPalette palette,
    required UserChatChannel channel,
    required bool active,
  }) => Material(
    color: active
        ? palette.onBackground.withValues(alpha: 0.10)
        : Colors.transparent,
    borderRadius: BorderRadius.circular(6),
    child: Row(
      children: [
        Expanded(
          child: _sidebarChannel(palette, Icons.tag, channel.name, active, () {
            _userChannels.chats[channel.id]?.loadHistory();
            setState(() => _selectedUserChannelId = channel.id);
          }),
        ),
        _channelAction(
          Icons.logout,
          AppLocalizations.of(context).chatLeaveChannel,
          () => _userChannels.leave(channel.id),
        ),
        if (channel.isOwner)
          _channelAction(
            Icons.delete,
            AppLocalizations.of(context).chatDeleteChannel,
            () => _userChannels.delete(channel.id),
            danger: true,
          ),
      ],
    ),
  );

  Widget _availableChannelRow(AppPalette palette, UserChatChannel channel) =>
      Row(
        children: [
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
              child: Row(
                children: [
                  Icon(Icons.tag, size: 18, color: palette.onBackgroundMuted),
                  const SizedBox(width: 7),
                  Expanded(
                    child: Text(
                      channel.name,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.spaceMono(
                        fontSize: 12,
                        color: palette.onBackgroundMuted,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          _channelAction(
            Icons.add,
            AppLocalizations.of(context).chatJoinChannel,
            () => _userChannels.join(channel.id),
          ),
        ],
      );

  Widget _channelAction(
    IconData icon,
    String tooltip,
    VoidCallback action, {
    bool danger = false,
  }) => IconButton(
    tooltip: tooltip,
    visualDensity: VisualDensity.compact,
    padding: const EdgeInsets.all(4),
    constraints: const BoxConstraints.tightFor(width: 28, height: 28),
    icon: Icon(icon, size: 16, color: danger ? Colors.redAccent : null),
    onPressed: action,
  );

  Widget _sidebarChannel(
    AppPalette palette,
    IconData icon,
    String label,
    bool active,
    VoidCallback onTap,
  ) => Material(
    color: active
        ? palette.onBackground.withValues(alpha: 0.10)
        : Colors.transparent,
    borderRadius: BorderRadius.circular(6),
    child: ListTile(
      dense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 8),
      leading: Icon(
        icon,
        size: 18,
        color: active ? AppTheme.accentCool : palette.onBackgroundMuted,
      ),
      title: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: GoogleFonts.spaceMono(
          fontSize: 12,
          color: active ? palette.onBackground : palette.onBackgroundMuted,
          fontWeight: active ? FontWeight.bold : FontWeight.normal,
        ),
      ),
      onTap: onTap,
    ),
  );

  Widget _header(
    AppPalette palette,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
  ) {
    final l10n = AppLocalizations.of(context);
    final selectedUser = _selectedUserChannelId == null
        ? null
        : _userChannels.channels
              .where((channel) => channel.id == _selectedUserChannelId)
              .firstOrNull;
    final icon = selectedUser != null
        ? Icons.tag
        : room != null && activeChannel == _ChatChannel.party
        ? Icons.groups
        : Icons.public;
    final label =
        selectedUser?.name ??
        (room != null && activeChannel == _ChatChannel.party
            ? l10n.partyChannel
            : l10n.generalChannel);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.12),
        border: Border(
          bottom: BorderSide(color: palette.glassBorder.withValues(alpha: 0.3)),
        ),
      ),
      child: Row(
        children: [
          Icon(icon, color: AppTheme.accentCool, size: 18),
          const SizedBox(width: 6),
          Expanded(
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: GoogleFonts.spaceMono(
                color: palette.onBackground,
                fontWeight: FontWeight.bold,
                fontSize: 13,
              ),
            ),
          ),
        ],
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
    final selectedUserChat = _selectedUserChannelId == null
        ? null
        : _userChannels.chats[_selectedUserChannelId];
    return Stack(
      children: [
        Positioned.fill(
          child: Offstage(
            offstage:
                selectedUserChat != null ||
                (room != null && activeChannel != _ChatChannel.general),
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
              offstage:
                  selectedUserChat != null ||
                  activeChannel != _ChatChannel.party,
              child: ChatPanel(
                key: ValueKey('party:${room.roomId}'),
                roomId: room.roomId,
                playerName: room.playerName,
                playerAvatar: AuthScope.of(context).user?.displayAvatar,
                onMount: _onPartyChatMount,
                onUnmount: _onPartyChatUnmount,
              ),
            ),
          ),
        if (selectedUserChat != null)
          Positioned.fill(
            child: ChatPanel(
              key: ValueKey(_selectedUserChannelId),
              roomId: _selectedUserChannelId!,
              playerName: widget.session.username ?? '',
              playerAvatar: AuthScope.of(context).user?.displayAvatar,
              service: selectedUserChat,
              onMount: _onUserChatMount,
              onUnmount: _onUserChatUnmount,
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
