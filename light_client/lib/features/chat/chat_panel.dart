import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/theme/app_palette.dart';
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
    this.onLiveMessage,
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
  StreamSubscription<void>? _historyResetSubscription;
  StreamSubscription<String>? _deletedSubscription;
  StreamSubscription<ChatMessage>? _liveSubscription;
  StreamSubscription<({String userId, String? nameColor})>?
  _recoloredSubscription;

  @override
  void initState() {
    super.initState();
    _service = widget.service ?? ChatService();
    _subscription = _service.messages.listen((_) {
      if (!mounted) return;
      setState(_syncMessages);
      _scrollToBottom();
    });
    _historyResetSubscription = _service.historyResets.listen((_) {
      if (mounted) setState(_syncMessages);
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

  void _syncMessages() {
    _messages
      ..clear()
      ..addAll(_service.currentMessages);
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
    _subscription?.cancel();
    _historyResetSubscription?.cancel();
    _deletedSubscription?.cancel();
    _liveSubscription?.cancel();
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
    return ScrollbarTheme(
      data: ScrollbarThemeData(
        thumbColor: WidgetStatePropertyAll(palette.onBackgroundMuted),
        trackColor: WidgetStatePropertyAll(
          palette.onBackground.withValues(alpha: 0.08),
        ),
        trackBorderColor: WidgetStatePropertyAll(palette.panelStroke(0.18)),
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
    final isMe = widget.userId != null && message.senderId == widget.userId;
    return Align(
      alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        constraints: const BoxConstraints(maxWidth: 230),
        decoration: BoxDecoration(
          color: AppPalette.of(context).isOrbital
              ? (isMe ? const Color(0xFFC9E5E8) : const Color(0xFFE5E9E5))
              : (isMe
                    ? AppPalette.of(context).actionStrong
                    : AppPalette.of(context).primary),
          border: Border.all(color: AppPalette.of(context).outline, width: 2),
        ),
        child: IntrinsicWidth(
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
                        color: AppPalette.of(context).isOrbital
                            ? AppPalette.of(context).onBackgroundMuted
                            : Colors.white70,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                message.content,
                style: GoogleFonts.spaceMono(
                  color: AppPalette.of(context).isOrbital
                      ? AppPalette.of(context).onBackground
                      : Colors.white,
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 4),
              Align(
                alignment: Alignment.centerRight,
                child: Text(
                  message.time,
                  key: const ValueKey('chat-message-time'),
                  style: GoogleFonts.spaceMono(
                    color: AppPalette.of(context).isOrbital
                        ? AppPalette.of(context).onBackgroundMuted
                        : Colors.white54,
                    fontSize: 9,
                  ),
                ),
              ),
            ],
          ),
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

  Widget _composer(AppPalette palette) {
    final border = palette.isOrbital
        ? OutlineInputBorder(
            borderRadius: BorderRadius.circular(6),
            borderSide: BorderSide(color: palette.outline, width: 2),
          )
        : null;
    return Padding(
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
                filled: palette.isOrbital ? true : null,
                fillColor: palette.isOrbital ? palette.surfaceBright : null,
                hintStyle: palette.isOrbital
                    ? TextStyle(color: palette.onBackgroundMuted)
                    : null,
                border: border,
                enabledBorder: border,
                disabledBorder: border,
                focusedBorder: border?.copyWith(
                  borderSide: BorderSide(color: palette.primary, width: 3),
                ),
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
}
