import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../auth/account_avatar.dart';
import 'chat_message.dart';
import 'chat_service.dart';

class ChatPanel extends StatefulWidget {
  const ChatPanel({
    required this.roomId,
    required this.playerName,
    this.playerAvatar,
    this.service,
    this.enabled = true,
    this.onMount,
    this.onUnmount,
    this.onLiveMessage,
    super.key,
  });

  final String roomId;
  final String playerName;

  /// Sent with each message so others see it next to [playerName] (3.4.1.3).
  final String? playerAvatar;
  final ChatService? service;
  final bool enabled;

  /// Fired from [State.initState]/[State.dispose]. Lets an ancestor reach
  /// this panel's state (e.g. to trigger a shake-sent reaction) even when
  /// the panel is rebuilt under a fresh key — such as `ObjectKey(service)`
  /// resetting the general channel's panel on reconnect — where a plain
  /// `GlobalKey` would go stale. [onUnmount] always fires with the exact
  /// state instance that mounted, so a later instance's registration can
  /// never be clobbered by an earlier instance's disposal.
  final void Function(ChatPanelState state)? onMount;
  final void Function(ChatPanelState state)? onUnmount;
  final void Function(ChatMessage message)? onLiveMessage;

  @override
  State<ChatPanel> createState() => ChatPanelState();
}

class ChatPanelState extends State<ChatPanel> {
  late final ChatService _service;
  final _controller = TextEditingController();
  final _focusNode = FocusNode();
  final _scrollController = ScrollController();
  final _messages = <ChatMessage>[];
  StreamSubscription<ChatMessage>? _subscription;
  StreamSubscription<String>? _deletedSubscription;
  StreamSubscription<ChatMessage>? _liveSubscription;
  String? _lastSentContent;

  @override
  void initState() {
    super.initState();
    _service = widget.service ?? ChatService();
    _subscription = _service.messages.listen((message) {
      if (!mounted) return;
      setState(() => _mergeMessage(message));
      _scrollToBottom();
    });
    for (final message in _service.currentMessages) {
      _mergeMessage(message);
    }
    _deletedSubscription = _service.deletedSenders.listen((userId) {
      if (!mounted) return;
      setState(() {
        for (var i = 0; i < _messages.length; i++) {
          if (_messages[i].senderId == userId) {
            _messages[i] = _messages[i].anonymized();
          }
        }
      });
    });
    _liveSubscription = _service.liveMessages.listen(
      (message) => widget.onLiveMessage?.call(message),
    );
    if (widget.service == null) _service.start(widget.roomId);
    widget.onMount?.call(this);
  }

  void _mergeMessage(ChatMessage message) {
    if (message.id != null) {
      final index = _messages.indexWhere((current) => current.id == message.id);
      if (index >= 0) {
        _messages[index] = message;
      } else {
        _messages.add(message);
      }
      _messages.sort((a, b) => (a.id ?? 0).compareTo(b.id ?? 0));
    } else {
      _messages.add(message);
    }
  }

  @override
  void dispose() {
    widget.onUnmount?.call(this);
    _subscription?.cancel();
    _deletedSubscription?.cancel();
    _liveSubscription?.cancel();
    if (widget.service == null) _service.dispose();
    _controller.dispose();
    _focusNode.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    });
  }

  /// Sends the current draft, then re-focuses the input regardless of
  /// whether the send happened via the button or the Enter key.
  void sendDraft() {
    final content = _controller.text;
    if (!widget.enabled || !_sendContent(content)) return;
    _controller.clear();
    _focusNode.requestFocus();
  }

  /// Sends [emoji] as a message, same as manually typing and sending it —
  /// used by a vertical shake (2.4).
  void sendReaction(String emoji) => _sendContent(emoji);

  /// Resends the last message this user sent, manually or as a reaction —
  /// used by a horizontal shake (2.4). No-op if nothing has been sent yet.
  void resendLastMessage() {
    final last = _lastSentContent;
    if (last != null) _sendContent(last);
  }

  bool _sendContent(String content) {
    final sent = _service.send(
      widget.roomId,
      widget.playerName,
      content,
      senderAvatar: widget.playerAvatar,
    );
    if (sent) _lastSentContent = content;
    return sent;
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return Column(
      children: [
        Expanded(child: _messagesList(palette)),
        _composer(palette),
      ],
    );
  }

  Widget _messagesList(AppPalette palette) {
    if (_messages.isEmpty) {
      return Center(
        child: Text(
          AppLocalizations.of(context).noMessages,
          style: GoogleFonts.spaceMono(
            color: palette.onBackgroundMuted,
            fontSize: 12,
          ),
        ),
      );
    }
    return ScrollbarTheme(
      data: ScrollbarThemeData(
        thumbColor: WidgetStatePropertyAll(palette.onBackgroundMuted),
        trackColor: WidgetStatePropertyAll(
          palette.onBackground.withValues(alpha: 0.08),
        ),
        trackBorderColor: WidgetStatePropertyAll(
          palette.glassBorder.withValues(alpha: 0.18),
        ),
      ),
      child: RawScrollbar(
        controller: _scrollController,
        thumbVisibility: true,
        trackVisibility: true,
        thickness: 6,
        radius: const Radius.circular(8),
        child: ListView.builder(
          controller: _scrollController,
          padding: const EdgeInsets.fromLTRB(10, 6, 14, 6),
          itemCount: _messages.length,
          itemBuilder: (context, index) => _messageBubble(_messages[index]),
        ),
      ),
    );
  }

  Widget _messageBubble(ChatMessage message) {
    final isMe = message.sender == widget.playerName;
    return Align(
      alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        constraints: const BoxConstraints(maxWidth: 230),
        decoration: BoxDecoration(
          color: isMe ? AppTheme.darkBlue : AppTheme.midBlue,
          border: Border.all(color: Colors.black, width: 2),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                _senderAvatar(message),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    // Stored under the shared marker, shown in the
                    // current language (3.3.1.13).
                    message.sender == ChatMessage.deletedSenderName
                        ? AppLocalizations.of(context).deletedSenderLabel
                        : message.sender,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.spaceMono(
                      color: Colors.white70,
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                Text(
                  message.time,
                  style: GoogleFonts.spaceMono(
                    color: Colors.white54,
                    fontSize: 9,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 2),
            Text(
              message.content,
              style: GoogleFonts.spaceMono(color: Colors.white, fontSize: 12),
            ),
          ],
        ),
      ),
    );
  }

  Widget _senderAvatar(ChatMessage message) {
    final image = accountAvatarImage(message.senderAvatar);
    return CircleAvatar(
      key: const ValueKey('chat-sender-avatar'),
      radius: 10,
      backgroundColor: Colors.white24,
      foregroundImage: image,
      // Drawn over the placeholder, which stays when there is no avatar or
      // its URL is dead (a photo since replaced or removed).
      onForegroundImageError: image == null ? null : (_, _) {},
      child: const Icon(Icons.person, size: 14, color: Colors.white70),
    );
  }

  Widget _composer(AppPalette palette) => Padding(
    padding: const EdgeInsets.all(8),
    child: Row(
      children: [
        Expanded(
          child: TextField(
            key: ValueKey('chat-input-${widget.roomId}'),
            enabled: widget.enabled,
            controller: _controller,
            focusNode: _focusNode,
            maxLength: maxMessageLength,
            style: GoogleFonts.spaceMono(
              color: palette.onBackground,
              fontSize: 12,
            ),
            decoration: InputDecoration(
              isDense: true,
              counterText: '',
              hintText: AppLocalizations.of(context).writeMessageHint,
            ),
            textInputAction: TextInputAction.send,
            onSubmitted: (_) => sendDraft(),
          ),
        ),
        const SizedBox(width: 8),
        IconButton(
          key: ValueKey('chat-send-${widget.roomId}'),
          onPressed: widget.enabled ? sendDraft : null,
          icon: Icon(Icons.send, color: palette.onBackground),
        ),
      ],
    ),
  );
}
