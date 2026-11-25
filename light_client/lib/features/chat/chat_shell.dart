import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../auth/auth_scope.dart';
import '../tutorial/tutorial_controller.dart';
import '../tutorial/tutorial_demo_channels.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import 'active_room.dart';
import 'chat_anchor.dart';
import 'chat_panel.dart';
import 'chat_message.dart';
import 'chat_service.dart';
import 'general_chat_session.dart';
import 'user_chat_channels.dart';

enum _ChatChannel { general, party }

const _tabSize = 52.0;
const _panelWidth = 520.0;
const _channelSidebarWidth = 160.0;
const _totalDrawerWidth = _tabSize + _panelWidth;
const _closedBubbleInset = 14.0;

/// Below this height (many players listed), the space under the game's
/// player list is too small for the chat.
const _minAnchoredHeight = 200.0;

/// How much of the screen the open drawer covers, toggle included.
const chatDrawerWidth = _totalDrawerWidth;

/// Global slide-out chat drawer, mirroring heavy_client's `ChatShellComponent`.
/// Mounted once above the whole app (see `InvasionApp.builder`) so it stays
/// visible across every screen, not just the waiting room.
class ChatShell extends StatefulWidget {
  const ChatShell({required this.session, this.socket, super.key});

  final GeneralChatSession session;
  final AppSocket? socket;

  @override
  State<ChatShell> createState() => _ChatShellState();
}

class _ChatShellState extends State<ChatShell> {
  bool _isExpanded = false;
  _ChatChannel _activeChannel = _ChatChannel.general;
  late final UserChatChannels _userChannels;
  final _channelFilter = TextEditingController();
  final _channelScroll = ScrollController();
  final _newChannelName = TextEditingController();
  String? _selectedUserChannelId;
  // Same panel in both drawer layouts: opening the keyboard switches from the
  // anchored one (game page) to the usual one, and without this key the panel
  // and its message field were rebuilt, dropping the focus (and the keyboard).
  final _panelKey = GlobalKey(debugLabel: 'chat-panel');
  final _unread = <String, int>{};
  StreamSubscription<UserChannelMessage>? _userMessageSubscription;
  StreamSubscription<ChatMessage>? _generalMessageSubscription;
  ChatService? _watchedGeneralChat;
  final _knownUserChannelIds = <String>{};
  String? _lastRoomId;

  @override
  void initState() {
    super.initState();
    _userChannels = UserChatChannels(socket: widget.socket)
      ..addListener(_reconcileSelectedChannel);
    _userMessageSubscription = _userChannels.liveMessages.listen(
      (event) => _onIncomingMessage(event.channelId, event.message),
    );
  }

  @override
  void dispose() {
    _channelFilter.dispose();
    _channelScroll.dispose();
    _newChannelName.dispose();
    _userChannels.removeListener(_reconcileSelectedChannel);
    _userMessageSubscription?.cancel();
    _generalMessageSubscription?.cancel();
    _userChannels.dispose();
    super.dispose();
  }

  void _reconcileSelectedChannel() {
    final memberIds = _userChannels.channels
        .where((channel) => channel.isMember)
        .map((channel) => channel.id)
        .toSet();
    final departedIds = _knownUserChannelIds.difference(memberIds);
    _knownUserChannelIds
      ..clear()
      ..addAll(memberIds);
    final selectedId = _selectedUserChannelId;
    if (!mounted) return;
    final selectionLost = selectedId != null && !memberIds.contains(selectedId);
    if (departedIds.isEmpty && !selectionLost) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      for (final id in departedIds) {
        _unread.remove(id);
      }
      if (selectionLost) {
        _selectedUserChannelId = null;
        _activeChannel = _ChatChannel.general;
      }
    });
  }

  void _watchGeneralChat(ChatService? chat) {
    if (identical(chat, _watchedGeneralChat)) return;
    _generalMessageSubscription?.cancel();
    _watchedGeneralChat = chat;
    _generalMessageSubscription = chat?.liveMessages.listen(
      (message) => _onIncomingMessage(generalChannelId, message),
    );
  }

  String _activeChannelId(ActiveRoomInfo? room) =>
      _selectedUserChannelId ??
      (room != null && _activeChannel == _ChatChannel.party
          ? room.roomId
          : generalChannelId);

  void _onIncomingMessage(String channelId, ChatMessage message) {
    final room = ActiveRoom.instance.current.value;
    if (!mounted) return;
    if (_isExpanded && _activeChannelId(room) == channelId) {
      if (_unread.remove(channelId) != null) setState(() {});
      return;
    }
    if (message.sender == widget.session.username ||
        message.sender == room?.playerName) {
      return;
    }
    setState(() => _unread[channelId] = (_unread[channelId] ?? 0) + 1);
  }

  void _selectChannel(String channelId, VoidCallback selection) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      selection();
      _unread.remove(channelId);
    });
  }

  int get _unreadTotal =>
      _unread.values.fold(0, (total, count) => total + count);

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.session,
    builder: (context, _) => ValueListenableBuilder<ActiveRoomInfo?>(
      valueListenable: ActiveRoom.instance.current,
      builder: (context, room, _) {
        _watchGeneralChat(widget.session.chat);
        if (_lastRoomId != room?.roomId) {
          if (_lastRoomId != null) _unread.remove(_lastRoomId);
          _lastRoomId = room?.roomId;
        }
        if (widget.session.joined) _userChannels.start();
        final activeChannel = room == null
            ? _ChatChannel.general
            : _activeChannel;
        return ListenableBuilder(
          listenable: _userChannels,
          builder: (context, _) => Stack(
            children: [
              ValueListenableBuilder<Rect?>(
                valueListenable: ChatAnchor.instance.rect,
                builder: (context, anchor, _) =>
                    _buildDrawer(context, room, activeChannel, anchor),
              ),
              if (_userChannels.deletedChannels.firstOrNull case final channel?)
                PixelAlertOverlay(
                  message: AppLocalizations.of(context)
                      .chatChannelDeleted(channel.name),
                  type: PixelAlertType.error,
                  onClose: () =>
                      _userChannels.dismissDeletedChannel(channel.id),
                ),
            ],
          ),
        );
      },
    ),
  );

  Widget _buildDrawer(
    BuildContext context,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
    Rect? anchorRect,
  ) {
    final media = MediaQuery.of(context);
    final keyboardHeight = media.viewInsets.bottom;
    // Game page: the drawer opens over the space under the player list. With
    // the keyboard up it goes back to its usual place, which stays above it.
    final anchor =
        anchorRect != null &&
            keyboardHeight == 0 &&
            anchorRect.height >= _minAnchoredHeight &&
            anchorRect.width > 0
        ? anchorRect
        : null;
    if (anchor != null) {
      return _buildAnchoredDrawer(context, room, activeChannel, anchor);
    }
    final visibleHeight =
        media.size.height - keyboardHeight - media.padding.top - 16;
    final panelHeight = math.min(
      (media.size.height * 0.58).clamp(280.0, 520.0),
      math.max(160.0, visibleHeight),
    );
    final panelWidth = math.min(_panelWidth, media.size.width - _tabSize);
    final drawerWidth = _tabSize + panelWidth;
    final closedFraction = (panelWidth - _closedBubbleInset) / drawerWidth;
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
            offset: expanded ? Offset.zero : Offset(closedFraction, 0),
            child: _closeOnTapOutside(
              Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  TutorialTarget(
                    spot: TutorialSpot.chatToggle,
                    child: _toggleTab(expanded),
                  ),
                  Visibility(
                    visible: expanded,
                    maintainState: true,
                    maintainAnimation: true,
                    maintainSize: true,
                    child: KeyedSubtree(
                      key: _panelKey,
                      child: _panel(
                        palette,
                        panelWidth,
                        panelHeight,
                        room,
                        activeChannel,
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

  // As wide and as tall as the anchor; closed, only the tab shows, at the
  // anchor's right edge.
  Widget _buildAnchoredDrawer(
    BuildContext context,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel,
    Rect anchor,
  ) {
    final media = MediaQuery.of(context);
    final palette = AppPalette.of(context);
    final panelWidth = anchor.width;
    final drawerWidth = _tabSize + panelWidth;
    final expanded =
        _isExpanded ||
        (TutorialScope.maybeOf(context)?.step?.opensChat ?? false);
    return Material(
      type: MaterialType.transparency,
      child: Padding(
        padding: EdgeInsets.only(
          top: anchor.top,
          right: math.max(0, media.size.width - anchor.right),
        ),
        child: Align(
          alignment: Alignment.topRight,
          child: SizedBox(
            height: anchor.height,
            child: AnimatedSlide(
              duration: const Duration(milliseconds: 320),
              curve: const Cubic(0.22, 1, 0.36, 1),
              offset: expanded
                  ? Offset.zero
                  : Offset(panelWidth / drawerWidth, 0),
              child: _closeOnTapOutside(
                Row(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    TutorialTarget(
                      spot: TutorialSpot.chatToggle,
                      child: _toggleTab(expanded),
                    ),
                    Visibility(
                      visible: expanded,
                      maintainState: true,
                      maintainAnimation: true,
                      maintainSize: true,
                      child: KeyedSubtree(
                        key: _panelKey,
                        child: _panel(
                          palette,
                          panelWidth,
                          anchor.height,
                          room,
                          activeChannel,
                          rounded: true,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  // A tap anywhere outside the drawer closes it, so it no longer covers the
  // page or its dialogs.
  Widget _closeOnTapOutside(Widget child) => TapRegion(
    onTapOutside: (_) {
      if (_isExpanded) setState(() => _isExpanded = false);
    },
    child: child,
  );

  Widget _toggleTab(bool expanded) => GestureDetector(
    key: const ValueKey('chat-toggle'),
    onTap: () => setState(() {
      _isExpanded = !_isExpanded;
      if (_isExpanded) {
        _unread.remove(_activeChannelId(ActiveRoom.instance.current.value));
      }
    }),
    child: Container(
      width: _tabSize,
      height: _tabSize,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: expanded
            ? AppPalette.of(context).actionStrong
            : AppPalette.of(context).action,
        border: Border.all(color: AppPalette.of(context).outline, width: 3),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : Colors.black,
            offset: Offset(-3, 3),
          ),
        ],
      ),
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          Icon(
            expanded ? Icons.chevron_right : Icons.forum,
            color: Colors.white,
          ),
          if (!_isExpanded && _unreadTotal > 0)
            Positioned(
              top: -9,
              right: -9,
              child: _unreadBadge(
                _unreadTotal,
                key: const ValueKey('chat-unread-total'),
              ),
            ),
        ],
      ),
    ),
  );

  Widget _panel(
    AppPalette palette,
    double panelWidth,
    double height,
    ActiveRoomInfo? room,
    _ChatChannel activeChannel, {
    bool rounded = false,
  }) => Container(
    width: panelWidth,
    height: height,
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: palette.panelFill(0.75),
      border: Border.all(color: palette.panelStroke(0.4), width: 2),
      borderRadius: rounded
          ? BorderRadius.circular(10)
          : const BorderRadius.only(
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
      color: palette.isOrbital
          ? palette.surfaceBright
          : Colors.black.withValues(alpha: 0.22),
      border: Border(right: BorderSide(color: palette.panelStroke(0.25))),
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
        Divider(height: 1, color: palette.panelStroke(0.2)),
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
                palette.panelStroke(0.18),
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
                    () => _selectChannel(generalChannelId, () {
                      _selectedUserChannelId = null;
                      _activeChannel = _ChatChannel.general;
                    }),
                    channelId: generalChannelId,
                  ),
                  if (room != null)
                    _sidebarChannel(
                      palette,
                      Icons.groups,
                      AppLocalizations.of(context).partyChannel,
                      _selectedUserChannelId == null &&
                          _activeChannel == _ChatChannel.party,
                      () => _selectChannel(room.roomId, () {
                        _selectedUserChannelId = null;
                        _activeChannel = _ChatChannel.party;
                      }),
                      channelId: room.roomId,
                    ),
                  _channelSection(
                    palette,
                    TutorialSpot.chatMyChannels,
                    AppLocalizations.of(context).chatMyChannels,
                    [
                      for (final channel in _visibleChannels(member: true))
                        _userChannelRow(
                          palette: palette,
                          channel: channel,
                          active: _selectedUserChannelId == channel.id,
                        ),
                    ],
                  ),
                  _channelSection(
                    palette,
                    TutorialSpot.chatChannels,
                    AppLocalizations.of(context).chatAvailableChannels,
                    [
                      for (final channel in _visibleChannels(member: false))
                        _availableChannelRow(palette, channel),
                    ],
                  ),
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
        Divider(height: 1, color: palette.panelStroke(0.2)),
        TutorialTarget(
          key: const ValueKey('chat-create-channel-form'),
          spot: TutorialSpot.chatCreateChannel,
          child: Padding(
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
                    side: BorderSide(color: palette.panelStroke(0.24)),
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
        ),
      ],
    ),
  );

  Widget _channelSection(
    AppPalette palette,
    TutorialSpot spot,
    String title,
    List<Widget> rows,
  ) {
    if (rows.isEmpty) return const SizedBox.shrink();
    return TutorialTarget(
      spot: spot,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 14, 8, 5),
            child: Text(
              title,
              style: GoogleFonts.spaceMono(
                fontSize: 10,
                color: palette.onBackgroundMuted,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          ...rows,
        ],
      ),
    );
  }

  List<UserChatChannel> _visibleChannels({required bool member}) {
    final demo = tutorialDemoChannels(
      AppLocalizations.of(context),
      TutorialScope.maybeOf(context)?.step,
    );
    if (demo != null) {
      return demo.where((channel) => channel.isMember == member).toList();
    }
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
          child: InkWell(
            borderRadius: BorderRadius.circular(6),
            onTap: () {
              _userChannels.chats[channel.id]?.loadHistory();
              _selectChannel(
                channel.id,
                () => _selectedUserChannelId = channel.id,
              );
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
              child: Row(
                children: [
                  Icon(
                    Icons.tag,
                    size: 15,
                    color: active
                        ? (palette.isOrbital
                              ? palette.primary
                              : AppTheme.accentCool)
                        : palette.onBackgroundMuted,
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      channel.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.spaceMono(
                        fontSize: 10.5,
                        color: active
                            ? palette.onBackground
                            : palette.onBackgroundMuted,
                        fontWeight: active
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                  ),
                  if ((_unread[channel.id] ?? 0) > 0) ...[
                    const SizedBox(width: 4),
                    _unreadBadge(
                      _unread[channel.id]!,
                      key: ValueKey('chat-unread-${channel.id}'),
                      outlined: false,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
        SizedBox(
          width: channel.isOwner ? 38 : 19,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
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
  }) => Tooltip(
    message: tooltip,
    child: InkWell(
      onTap: action,
      child: SizedBox(
        width: 19,
        height: 28,
        child: Icon(icon, size: 13, color: danger ? Colors.redAccent : null),
      ),
    ),
  );

  Widget _unreadBadge(int count, {Key? key, bool outlined = true}) => Container(
    key: key,
    constraints: BoxConstraints(
      minWidth: outlined ? 20 : 18,
      minHeight: outlined ? 20 : 18,
    ),
    padding: const EdgeInsets.symmetric(horizontal: 5),
    decoration: BoxDecoration(
      color: const Color(0xFFF02849),
      borderRadius: BorderRadius.circular(10),
      border: outlined
          ? Border.all(color: AppPalette.of(context).outline, width: 2)
          : null,
    ),
    alignment: Alignment.center,
    child: Text(
      count > 99 ? '99+' : '$count',
      style: const TextStyle(
        color: Colors.white,
        fontSize: 10,
        fontWeight: FontWeight.bold,
        height: 1,
      ),
    ),
  );

  Widget _sidebarChannel(
    AppPalette palette,
    IconData icon,
    String label,
    bool active,
    VoidCallback onTap, {
    String? channelId,
  }) => Material(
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
        color: active
            ? (palette.isOrbital ? palette.primary : AppTheme.accentCool)
            : palette.onBackgroundMuted,
      ),
      title: Row(
        children: [
          Expanded(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: GoogleFonts.spaceMono(
                fontSize: 12,
                color: active
                    ? palette.onBackground
                    : palette.onBackgroundMuted,
                fontWeight: active ? FontWeight.bold : FontWeight.normal,
              ),
            ),
          ),
          if (channelId != null && (_unread[channelId] ?? 0) > 0) ...[
            const SizedBox(width: 5),
            _unreadBadge(
              _unread[channelId]!,
              key: ValueKey('chat-unread-$channelId'),
              outlined: false,
            ),
          ],
        ],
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
        border: Border(bottom: BorderSide(color: palette.panelStroke(0.3))),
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
                      userId: AuthScope.of(context).user?.id,
                      playerAvatar: AuthScope.of(context).user?.displayAvatar,
                      playerNameColor: AuthScope.of(context).user?.nameColor,
                      service: service,
                      enabled: widget.session.canSend,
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
                userId: AuthScope.of(context).user?.id,
                playerAvatar: AuthScope.of(context).user?.displayAvatar,
                onLiveMessage: (message) =>
                    _onIncomingMessage(room.roomId, message),
                playerNameColor: AuthScope.of(context).user?.nameColor,
              ),
            ),
          ),
        if (selectedUserChat != null)
          Positioned.fill(
            child: ChatPanel(
              key: ValueKey(_selectedUserChannelId),
              roomId: _selectedUserChannelId!,
              playerName: widget.session.username ?? '',
              userId: AuthScope.of(context).user?.id,
              playerAvatar: AuthScope.of(context).user?.displayAvatar,
              playerNameColor: AuthScope.of(context).user?.nameColor,
              service: selectedUserChat,
            ),
          ),
      ],
    );
  }
}
