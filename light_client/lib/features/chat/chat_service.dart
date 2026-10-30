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
  final _liveMessages = StreamController<ChatMessage>.broadcast();
  final _messageHistory = <ChatMessage>[];
  final _deletedSenders = StreamController<String>.broadcast();
  final _recoloredSenders =
      StreamController<({String userId, String? nameColor})>.broadcast();
  String? _roomId;
  late final void Function(dynamic) _messageHandler;
  late final void Function(dynamic) _deletedHandler;
  late final void Function(dynamic) _historyHandler;
  late final void Function(dynamic) _historyRejectedHandler;
  late final void Function(dynamic) _identityHandler;
  late final void Function(dynamic) _recoloredHandler;
  bool _listening = false;
  Timer? _historyRetryTimer;
  int _historyRetryCount = 0;
  static const _maxHistoryRetries = 4;

  Stream<ChatMessage> get messages => _messages.stream;
  Stream<ChatMessage> get liveMessages => _liveMessages.stream;
  List<ChatMessage> get currentMessages => List.unmodifiable(_messageHistory);

  /// Ids of accounts deleted since: their messages read "[supprimé]".
  Stream<String> get deletedSenders => _deletedSenders.stream;

  /// Accounts that equipped another username effect since: their past
  /// messages show the new one.
  Stream<({String userId, String? nameColor})> get recoloredSenders =>
      _recoloredSenders.stream;

  void start(String roomId, {bool loadInitialHistory = true}) {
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
      final displayed = received.withTime(_displayTime(received));
      _publish(displayed);
      _liveMessages.add(displayed);
    };
    _deletedHandler = (dynamic data) {
      if (_disposed || data is! Map) return;
      final userId = data['userId'];
      if (userId is String) {
        for (var i = 0; i < _messageHistory.length; i++) {
          if (_messageHistory[i].senderId == userId) {
            _messageHistory[i] = _messageHistory[i].anonymized();
          }
        }
        _deletedSenders.add(userId);
      }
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
    _identityHandler = (dynamic data) {
      if (_disposed || data is! Map) return;
      final userId = data['userId']?.toString();
      final username = data['username']?.toString();
      if (userId == null || username == null) return;
      final avatar = data['avatar']?.toString();
      for (var i = 0; i < _messageHistory.length; i++) {
        if (_messageHistory[i].senderId != userId) continue;
        _messageHistory[i] = _messageHistory[i].withIdentity(username, avatar);
        _messages.add(_messageHistory[i]);
      }
    };
    _socket.on(SocketEvents.identityUpdated, _identityHandler);
    _historyHandler = (dynamic data) {
      if (_disposed || data is! Map || data['roomId'] != _roomId) return;
      _historyRetryCount = 0;
      _historyRetryTimer?.cancel();
      final rawMessages = data['messages'];
      if (rawMessages is! List) return;
      for (final raw in rawMessages) {
        if (raw is! Map) continue;
        final message = ChatMessage.fromJson(raw.cast<String, dynamic>());
        _publish(message.withTime(_displayTime(message)));
      }
      final next = data['nextBeforeId'];
      if (data['hasMore'] == true && next is num) loadHistory(next.toInt());
    };
    _socket.on(SocketEvents.chatHistoryPage, _historyHandler);
    _historyRejectedHandler = (dynamic data) {
      if (_disposed || data is! Map || data['roomId'] != _roomId) return;
      if (_historyRetryCount >= _maxHistoryRetries) return;
      _historyRetryCount++;
      _historyRetryTimer?.cancel();
      _historyRetryTimer = Timer(
        const Duration(milliseconds: 250),
        loadHistory,
      );
    };
    _socket.on(SocketEvents.chatHistoryRejected, _historyRejectedHandler);
    _socket.on(SocketEvents.senderNameColorChanged, _recoloredHandler);
    _listening = true;
    if (_socket.connected && loadInitialHistory) loadHistory();
  }

  void loadHistory([int? beforeId]) {
    if (_disposed || !_socket.connected || _roomId == null) return;
    _socket.emit(SocketEvents.getChatHistory, {
      'roomId': _roomId,
      'beforeId': ?beforeId,
    });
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

  String _displayTime(ChatMessage message) {
    final date = message.createdAt?.toLocal();
    if (date == null) return _now();
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(date.hour)}:${two(date.minute)}:${two(date.second)}';
  }

  void _publish(ChatMessage message) {
    if (message.id != null) {
      final index = _messageHistory.indexWhere(
        (current) => current.id == message.id,
      );
      if (index >= 0) {
        _messageHistory[index] = message;
      } else {
        _messageHistory.add(message);
      }
      _messageHistory.sort((a, b) => (a.id ?? 0).compareTo(b.id ?? 0));
    } else {
      _messageHistory.add(message);
    }
    _messages.add(message);
  }

  void dispose() {
    _disposed = true;
    _historyRetryTimer?.cancel();
    if (_listening) {
      _socket.off(SocketEvents.receiveMessage, _messageHandler);
      _socket.off(SocketEvents.senderDeleted, _deletedHandler);
      _socket.off(SocketEvents.identityUpdated, _identityHandler);
      _socket.off(SocketEvents.chatHistoryPage, _historyHandler);
      _socket.off(SocketEvents.chatHistoryRejected, _historyRejectedHandler);
      _socket.off(SocketEvents.senderNameColorChanged, _recoloredHandler);
    }
    _messages.close();
    _liveMessages.close();
    _deletedSenders.close();
    _recoloredSenders.close();
  }
}
