import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import 'chat_message.dart';
import 'chat_service.dart';

class UserChannelMessage {
  const UserChannelMessage(this.channelId, this.message);
  final String channelId;
  final ChatMessage message;
}

class UserChatChannel {
  const UserChatChannel({
    required this.id,
    required this.name,
    required this.isMember,
    required this.isOwner,
  });
  factory UserChatChannel.fromJson(Map<String, dynamic> json) =>
      UserChatChannel(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        isMember: json['isMember'] == true,
        isOwner: json['isOwner'] == true,
      );
  final String id;
  final String name;
  final bool isMember;
  final bool isOwner;
}

class UserChatChannels extends ChangeNotifier {
  UserChatChannels({AppSocket? socket})
    : _socket = socket ?? AppSocket.instance;
  final AppSocket _socket;
  final channels = <UserChatChannel>[];
  final chats = <String, ChatService>{};
  final deletedChannels = <UserChatChannel>[];
  final _liveMessages = StreamController<UserChannelMessage>.broadcast();
  final _chatSubscriptions = <String, StreamSubscription<ChatMessage>>{};
  Stream<UserChannelMessage> get liveMessages => _liveMessages.stream;
  bool _started = false;
  int _nextRequestId = 0;
  int _latestRequestId = 0;
  String? lastError;
  late final void Function(dynamic) _listHandler;
  late final void Function(dynamic) _changeHandler;
  late final void Function(dynamic) _deleteHandler;
  late final void Function(dynamic) _rejectedHandler;

  void start() {
    if (_started) {
      if (_socket.connected) list();
      return;
    }
    if (!_socket.connected) return;
    _started = true;
    _listHandler = (data) {
      if (data is! Map || data['channels'] is! List) return;
      final requestId = data['requestId'];
      if (requestId is num && requestId.toInt() != _latestRequestId) return;
      final retained = data['filter']?.toString().isNotEmpty == true
          ? channels.where((channel) => channel.isMember).toList()
          : <UserChatChannel>[];
      final incoming = (data['channels'] as List)
          .whereType<Map>()
          .map((item) => UserChatChannel.fromJson(item.cast<String, dynamic>()))
          .toList();
      channels
        ..clear()
        ..addAll(
          retained.where(
            (channel) => !incoming.any((found) => found.id == channel.id),
          ),
        )
        ..addAll(incoming);
      final memberIds = channels
          .where((channel) => channel.isMember)
          .map((channel) => channel.id)
          .toSet();
      for (final channel in channels.where((channel) => channel.isMember)) {
        if (!chats.containsKey(channel.id)) {
          final chat = ChatService(appSocket: _socket)
            ..start(channel.id, loadInitialHistory: false);
          chats[channel.id] = chat;
          _chatSubscriptions[channel.id] = chat.liveMessages.listen(
            (message) =>
                _liveMessages.add(UserChannelMessage(channel.id, message)),
          );
        }
      }
      for (final id
          in chats.keys.where((id) => !memberIds.contains(id)).toList()) {
        _chatSubscriptions.remove(id)?.cancel();
        chats.remove(id)?.dispose();
      }
      notifyListeners();
    };
    _changeHandler = (_) => list();
    _deleteHandler = (data) {
      final channelId = data is Map ? data['channelId']?.toString() : null;
      if (channelId != null) {
        final channel = channels
            .where((channel) => channel.id == channelId && channel.isMember)
            .firstOrNull;
        if (channel != null) deletedChannels.add(channel);
        channels.removeWhere((channel) => channel.id == channelId);
        _chatSubscriptions.remove(channelId)?.cancel();
        chats.remove(channelId)?.dispose();
        notifyListeners();
      }
      list();
    };
    _rejectedHandler = (data) {
      final action = data is Map ? data['action']?.toString() : null;
      final error = data is Map ? data['error']?.toString() : null;
      lastError = [action, error].whereType<String>().join(': ');
      if (lastError!.isEmpty) lastError = 'databaseError';
      notifyListeners();
    };
    _socket.on(SocketEvents.userChatChannels, _listHandler);
    _socket.on(SocketEvents.userChatChannelChanged, _changeHandler);
    _socket.on(SocketEvents.userChatChannelDeleted, _deleteHandler);
    _socket.on(SocketEvents.userChatChannelRejected, _rejectedHandler);
    list();
  }

  void list([String filter = '']) {
    lastError = null;
    final requestId = ++_nextRequestId;
    _latestRequestId = requestId;
    _socket.emit(SocketEvents.listUserChatChannels, {
      'filter': filter,
      'requestId': requestId,
    });
  }

  void create(String name) {
    lastError = null;
    _socket.emit(SocketEvents.createUserChatChannel, {'name': name});
  }

  void join(String id) {
    lastError = null;
    _socket.emit(SocketEvents.joinUserChatChannel, id);
  }

  void leave(String id) => _socket.emit(SocketEvents.leaveUserChatChannel, id);
  void dismissDeletedChannel(String id) {
    deletedChannels.removeWhere((channel) => channel.id == id);
    notifyListeners();
  }

  void delete(String id) =>
      _socket.emit(SocketEvents.deleteUserChatChannel, id);

  @override
  void dispose() {
    if (_started) {
      _socket.off(SocketEvents.userChatChannels, _listHandler);
      _socket.off(SocketEvents.userChatChannelChanged, _changeHandler);
      _socket.off(SocketEvents.userChatChannelDeleted, _deleteHandler);
      _socket.off(SocketEvents.userChatChannelRejected, _rejectedHandler);
    }
    for (final chat in chats.values) {
      chat.dispose();
    }
    for (final subscription in _chatSubscriptions.values) {
      subscription.cancel();
    }
    _liveMessages.close();
    super.dispose();
  }
}
