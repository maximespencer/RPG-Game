import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../auth/account_avatar.dart';
import '../boutique/name_effect_text.dart';
import 'chat_message.dart';
import 'chat_service.dart';

class ChatPanel extends StatefulWidget {
  const ChatPanel({
    required this.roomId,
    required this.playerName,
    this.userId,
    this.playerAvatar,
    this.playerNameColor,
    this.service,
    this.enabled = true,
    super.key,
  });

  final String roomId;
  final String playerName;

  /// The logged-in account: its messages are the ones drawn as "mine".
  /// Matched on id, since a rename would orphan name-matched messages.
  final String? userId;

  /// Sent with each message so others see it next to [playerName] (3.4.1.3).
  final String? playerAvatar;

  /// Sent with each message so others see [playerName] in that color.
  final String? playerNameColor;
  final ChatService? service;
  final bool enabled;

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
  StreamSubscription<({String userId, String? nameColor})>?
  _recoloredSubscription;

  @override
  void initState() {
    super.initState();
    _service = widget.service ?? ChatService();
    _subscription = _service.messages.listen((message) {
      if (!mounted) return;
      setState(() => _messages.add(message));
      _scrollToBottom();
    });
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
    _recoloredSubscription = _service.recoloredSenders.listen((change) {
      if (!mounted) return;
      setState(() {
        for (var i = 0; i < _messages.length; i++) {
          if (_messages[i].senderId == change.userId) {
            _messages[i] = _messages[i].withNameColor(change.nameColor);
          }
        }
      });
    });
    if (widget.service == null) _service.start(widget.roomId);
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _deletedSubscription?.cancel();
    _recoloredSubscription?.cancel();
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
    if (!widget.enabled) return;
    final sent = _service.send(
      widget.roomId,
      widget.playerName,
      _controller.text,
      senderAvatar: widget.playerAvatar,
      senderNameColor: widget.playerNameColor,
    );
    if (!sent) return;
    _controller.clear();
    _focusNode.requestFocus();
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
    return ListView.builder(
      controller: _scrollController,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      itemCount: _messages.length,
      itemBuilder: (context, index) => _messageBubble(_messages[index]),
    );
  }

  Widget _messageBubble(ChatMessage message) {
    final isMe = widget.userId != null && message.senderId == widget.userId;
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
                  child: NameEffectText(
                    // Stored under the shared marker, shown in the
                    // current language (3.3.1.13).
                    message.sender == ChatMessage.deletedSenderName
                        ? AppLocalizations.of(context).deletedSenderLabel
                        : message.sender,
                    itemId: message.senderNameColor,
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
