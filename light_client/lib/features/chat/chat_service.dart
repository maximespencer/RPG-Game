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
  final _deletedSenders = StreamController<String>.broadcast();
  final _recoloredSenders =
      StreamController<({String userId, String? nameColor})>.broadcast();
  String? _roomId;
  late final void Function(dynamic) _messageHandler;
  late final void Function(dynamic) _deletedHandler;
  late final void Function(dynamic) _recoloredHandler;
  bool _listening = false;

  Stream<ChatMessage> get messages => _messages.stream;

  /// Ids of accounts deleted since: their messages read "[supprimé]".
  Stream<String> get deletedSenders => _deletedSenders.stream;

  /// Accounts that equipped another username effect since: their past
  /// messages show the new one.
  Stream<({String userId, String? nameColor})> get recoloredSenders =>
      _recoloredSenders.stream;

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
      _messages.add(received.withTime(_now()));
    };
    _deletedHandler = (dynamic data) {
      if (_disposed || data is! Map) return;
      final userId = data['userId'];
      if (userId is String) _deletedSenders.add(userId);
    };
    _recoloredHandler = (dynamic data) {
      if (_disposed || data is! Map) return;
      final userId = data['userId'];
      final nameColor = data['nameColor'];
      if (userId is! String || (nameColor != null && nameColor is! String)) {
        return;
      }
      _recoloredSenders.add((userId: userId, nameColor: nameColor as String?));
    };
    _socket.on(SocketEvents.receiveMessage, _messageHandler);
    _socket.on(SocketEvents.senderDeleted, _deletedHandler);
    _socket.on(SocketEvents.senderNameColorChanged, _recoloredHandler);
    _listening = true;
  }

  bool send(
    String roomId,
    String sender,
    String content, {
    String? senderAvatar,
    String? senderNameColor,
  }) {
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
      'message': ChatMessage(
        sender: sender,
        content: content,
        time: _now(),
        senderAvatar: senderAvatar,
        senderNameColor: senderNameColor,
      ).toJson(),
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
    if (_listening) {
      _socket.off(SocketEvents.receiveMessage, _messageHandler);
      _socket.off(SocketEvents.senderDeleted, _deletedHandler);
      _socket.off(SocketEvents.senderNameColorChanged, _recoloredHandler);
    }
    _messages.close();
    _deletedSenders.close();
    _recoloredSenders.close();
  }
}
