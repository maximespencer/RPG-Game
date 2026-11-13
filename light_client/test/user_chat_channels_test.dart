import 'package:flutter_application_1/features/chat/user_chat_channels.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  test('lists channels, opens member chats and sends management commands', () {
    final socket = FakeAppSocket()..connected = true;
    final controller = UserChatChannels(socket: socket)..start();
    addTearDown(controller.dispose);

    expect(socket.sent.first.event, SocketEvents.listUserChatChannels);
    socket.receive(SocketEvents.userChatChannels, {
      'channels': [
        {
          'id': 'user-channel:1',
          'name': 'Amis',
          'isMember': true,
          'isOwner': true,
        },
        {
          'id': 'user-channel:2',
          'name': 'Public',
          'isMember': false,
          'isOwner': false,
        },
      ],
    });

    expect(controller.channels, hasLength(2));
    expect(controller.chats.containsKey('user-channel:1'), isTrue);
    controller.join('user-channel:2');
    controller.leave('user-channel:1');
    controller.delete('user-channel:1');

    expect(
      socket.sent.map((item) => item.event),
      containsAll([
        SocketEvents.joinUserChatChannel,
        SocketEvents.leaveUserChatChannel,
        SocketEvents.deleteUserChatChannel,
      ]),
    );
  });

  test('refreshes after a later start and exposes server rejections', () {
    final socket = FakeAppSocket();
    final controller = UserChatChannels(socket: socket)..start();
    addTearDown(controller.dispose);

    expect(socket.sent, isEmpty);
    socket.connected = true;
    controller.start();
    expect(socket.sent.single.event, SocketEvents.listUserChatChannels);

    socket.receive(SocketEvents.userChatChannelRejected, {
      'action': 'create',
      'error': 'databaseError',
    });
    expect(controller.lastError, 'create: databaseError');
  });

  test('ignores an older channel list received after a newer one', () {
    final socket = FakeAppSocket()..connected = true;
    final controller = UserChatChannels(socket: socket)..start();
    addTearDown(controller.dispose);
    final firstId = (socket.sent.last.data as Map)['requestId'];
    controller.list('amis');
    final secondId = (socket.sent.last.data as Map)['requestId'];

    socket.receive(SocketEvents.userChatChannels, {
      'requestId': secondId,
      'filter': 'amis',
      'channels': [
        {
          'id': 'user-channel:new',
          'name': 'Amis',
          'isMember': false,
          'isOwner': false,
        },
      ],
    });
    socket.receive(SocketEvents.userChatChannels, {
      'requestId': firstId,
      'filter': '',
      'channels': [
        {
          'id': 'user-channel:old',
          'name': 'Ancien',
          'isMember': false,
          'isOwner': false,
        },
      ],
    });

    expect(controller.channels.single.id, 'user-channel:new');
  });

  test('removes a deleted channel and its chat immediately', () {
    final socket = FakeAppSocket()..connected = true;
    final controller = UserChatChannels(socket: socket)..start();
    addTearDown(controller.dispose);
    final requestId = (socket.sent.last.data as Map)['requestId'];
    socket.receive(SocketEvents.userChatChannels, {
      'requestId': requestId,
      'filter': '',
      'channels': [
        {
          'id': 'user-channel:deleted',
          'name': 'Supprimé',
          'isMember': true,
          'isOwner': false,
        },
      ],
    });
    expect(controller.chats, contains('user-channel:deleted'));

    socket.receive(SocketEvents.userChatChannelDeleted, {
      'channelId': 'user-channel:deleted',
    });

    expect(controller.channels, isEmpty);
    expect(controller.deletedChannels.single.name, 'Supprimé');
    expect(controller.chats, isNot(contains('user-channel:deleted')));
    expect(socket.sent.last.event, SocketEvents.listUserChatChannels);
    socket.receive(SocketEvents.userChatChannelDeleted, {
      'channelId': 'user-channel:deleted',
    });
    expect(controller.deletedChannels, hasLength(1));
    controller.dismissDeletedChannel('user-channel:deleted');
    expect(controller.deletedChannels, isEmpty);
  });

  test('does not notify a non-member when an available channel is deleted', () {
    final socket = FakeAppSocket()..connected = true;
    final controller = UserChatChannels(socket: socket)..start();
    addTearDown(controller.dispose);
    socket.receive(SocketEvents.userChatChannels, {
      'channels': [
        {'id': 'public', 'name': 'Public', 'isMember': false, 'isOwner': false},
      ],
    });
    socket.receive(SocketEvents.userChatChannelDeleted, {
      'channelId': 'public',
    });
    expect(controller.deletedChannels, isEmpty);
  });
}
