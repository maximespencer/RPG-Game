import 'dart:async';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import 'chat_message.dart';

/// Mirrors `MAX_MESSAGE_LENGTH` in `common/constants/consts.ts`.
const maxMessageLength = 200;

class ChatService {
  ChatService({AppSocket? appSocket, this.canSend})
    : _socket = appSocket ?? AppSocket.instance;

  final AppSocket _socket;
  final bool Function()? canSend;
  bool _disposed = false;
  final _messages = StreamController<ChatMessage>.broadcast();
  String? _roomId;
  late final void Function(dynamic) _messageHandler;
  bool _listening = false;

  Stream<ChatMessage> get messages => _messages.stream;

  void start(String roomId) {
    _roomId = roomId;
    if (_listening) return;
    _messageHandler = (dynamic data) {
      if (_disposed) return;
      if (data is! Map) return;
      final broadcast = data.cast<String, dynamic>();
      if (broadcast['roomId'] != _roomId) return;
      final message = broadcast['message'];
      if (message is! Map) return;
      final received = ChatMessage.fromJson(message.cast<String, dynamic>());
      _messages.add(
        ChatMessage(
          sender: received.sender,
          content: received.content,
          time: _now(),
        ),
      );
    };
    _socket.on(SocketEvents.receiveMessage, _messageHandler);
    _listening = true;
  }

  bool send(String roomId, String sender, String content) {
    final trimmed = content.trim();
    if (_disposed ||
        !_socket.connected ||
        !(canSend?.call() ?? true) ||
        roomId != _roomId ||
        trimmed.isEmpty ||
        content.length > maxMessageLength) {
      return false;
    }
    _socket.emit(SocketEvents.sendMessage, {
      'roomId': roomId,
      'message': {'sender': sender, 'content': content, 'time': _now()},
    });
    return true;
  }
  
  String _now() {
    final now = DateTime.now();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(now.hour)}:${two(now.minute)}:${two(now.second)}';
  }

  void dispose() {
    _disposed = true;
    if (_listening) _socket.off(SocketEvents.receiveMessage, _messageHandler);
    _messages.close();
  }
}
