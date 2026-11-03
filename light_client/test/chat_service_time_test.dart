import 'package:flutter_application_1/features/chat/chat_message.dart';
import 'package:flutter_application_1/features/chat/chat_service.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';

String _hms(DateTime t) => [
  t.hour,
  t.minute,
  t.second,
].map((n) => n.toString().padLeft(2, '0')).join(':');

void main() {
  // Regression: the sender's wall-clock time was shown as-is, so players in other time zones saw the
  // sender's hour instead of their own.
  test('a received message is stamped with the receiver local time, not the sender time', () async {
    final socket = FakeAppSocket()..connected = true;
    final chat = ChatService(appSocket: socket)..start('room');
    addTearDown(chat.dispose);
    final received = <ChatMessage>[];
    final sub = chat.messages.listen(received.add);
    addTearDown(sub.cancel);

    final before = DateTime.now();
    socket.receive(SocketEvents.receiveMessage, {
      'roomId': 'room',
      'message': {
        'sender': 'Joueur',
        'content': 'salut',
        'time': 'heure-expediteur',
      },
    });
    await Future<void>.delayed(Duration.zero);
    final after = DateTime.now();

    expect(received, hasLength(1));
    expect(received.single.sender, 'Joueur');
    expect(received.single.content, 'salut');
    expect(received.single.time, isNot('heure-expediteur'));
    expect([_hms(before), _hms(after)], contains(received.single.time));
  });

  test(
    'history pages are requested until complete and keep server ids',
    () async {
      final socket = FakeAppSocket()..connected = true;
      final chat = ChatService(appSocket: socket)..start('room');
      addTearDown(chat.dispose);
      final received = <ChatMessage>[];
      final sub = chat.messages.listen(received.add);
      addTearDown(sub.cancel);

      expect(socket.sent.first.event, SocketEvents.getChatHistory);
      socket.receive(SocketEvents.chatHistoryPage, {
        'visibilityVersion':
            (socket.sent.last.data as Map)['visibilityVersion'],
        'roomId': 'room',
        'messages': [
          {
            'id': 2,
            'sender': 'Joueur',
            'content': 'ancien',
            'time': '',
            'createdAt': '2026-01-01T12:00:00Z',
          },
        ],
        'hasMore': true,
        'nextBeforeId': 2,
      });
      await Future<void>.delayed(Duration.zero);

      expect(received.single.id, 2);
      expect(socket.sent.last.event, SocketEvents.getChatHistory);
      expect(socket.sent.last.data, {
        'roomId': 'room',
        'beforeId': 2,
        'visibilityVersion':
            (socket.sent.first.data as Map)['visibilityVersion'],
      });
    },
  );

  test(
    'history is retried when the first request precedes the room join',
    () async {
      final socket = FakeAppSocket()..connected = true;
      final chat = ChatService(appSocket: socket)..start('room');
      addTearDown(chat.dispose);

      socket.receive(SocketEvents.chatHistoryRejected, {'roomId': 'room'});
      await Future<void>.delayed(const Duration(milliseconds: 300));

      expect(
        socket.sent.where(
          (event) => event.event == SocketEvents.getChatHistory,
        ),
        hasLength(2),
      );
    },
  );

  test('updates every loaded message when a sender changes identity', () async {
    final socket = FakeAppSocket()..connected = true;
    final chat = ChatService(appSocket: socket)..start('room');
    addTearDown(chat.dispose);
    socket.receive(SocketEvents.chatHistoryPage, {
      'visibilityVersion': (socket.sent.last.data as Map)['visibilityVersion'],
      'roomId': 'room',
      'messages': [
        {
          'id': 1,
          'senderId': 'user-1',
          'sender': 'Ancien',
          'senderAvatar': 'old.png',
          'content': 'message',
          'time': '',
        },
      ],
      'hasMore': false,
    });

    socket.receive(SocketEvents.identityUpdated, {
      'userId': 'user-1',
      'username': 'Nouveau',
      'avatar': 'new.png',
    });
    await Future<void>.delayed(Duration.zero);

    expect(chat.currentMessages.single.sender, 'Nouveau');
    expect(chat.currentMessages.single.senderAvatar, 'new.png');
  });
  test('block clears cached messages and unblock restores them while rejecting stale history', () async {
    final socket = FakeAppSocket()..connected = true;
    final chat = ChatService(appSocket: socket)..start('room');
    addTearDown(chat.dispose);
    final message = {
      'id': 1,
      'senderId': 'peer',
      'sender': 'Bob',
      'content': 'past',
      'time': '',
    };
    void deliver(int version, List<Map<String, Object>> messages) =>
        socket.receive(SocketEvents.chatHistoryPage, {
          'roomId': 'room',
          'visibilityVersion': version,
          'messages': messages,
          'hasMore': false,
        });
    final initial = (socket.sent.last.data as Map)['visibilityVersion'] as int;
    deliver(initial, [message]);
    expect(chat.currentMessages.single.content, 'past');
    socket.receive(SocketEvents.friendsChanged, {'kind': 'blockingChanged'});
    final blocked = (socket.sent.last.data as Map)['visibilityVersion'] as int;
    expect(chat.currentMessages, isEmpty);
    deliver(initial, [message]);
    expect(chat.currentMessages, isEmpty);
    deliver(blocked, []);
    socket.receive(SocketEvents.friendsChanged, {
      'kind': 'blockingChanged',
      'silent': true,
    });
    final unblocked =
        (socket.sent.last.data as Map)['visibilityVersion'] as int;
    deliver(blocked, []);
    deliver(unblocked, [message]);
    expect(chat.currentMessages.single.content, 'past');
  });
}
