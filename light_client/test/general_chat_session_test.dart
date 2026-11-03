import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/chat/active_room.dart';
import 'package:flutter_application_1/features/chat/general_chat_session.dart';
import 'package:flutter_application_1/features/join/data/available_games_service.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
  late FakeAppSocket socket;
  late GeneralChatSession chat;
  setUp(() {
    service = FakeAuthService()..accessToken = 'test-token';
    auth = AuthState(service: service);
    socket = FakeAppSocket();
    chat = GeneralChatSession(auth: auth, socket: socket);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    addTearDown(chat.dispose);
  });
  Future<bool> login() =>
      auth.login(identifier: 'testName', password: 'password');

  test(
    'joins only after login with the JWT and waits for server confirmation',
    () async {
      expect(socket.sent, isEmpty);
      expect(chat.chat, isNull);
      await login();
      expect(socket.sent.single.event, SocketEvents.joinGeneralChannel);
      expect(socket.sent.single.data, {'accessToken': 'test-token'});
      expect(chat.username, testProfile.username);
      expect(chat.chat!.send('general', chat.username!, 'Bonjour'), isFalse);
      socket.receive(SocketEvents.generalChannelJoined);
      expect(chat.chat!.send('general', chat.username!, 'Bonjour'), isTrue);
      expect(socket.sent.last.data['message']['sender'], testProfile.username);
      expect(socket.sent.last.data['roomId'], 'general');
      expect(chat.chat!.send('general', chat.username!, ' '), isFalse);
      expect(chat.chat!.send('general', chat.username!, 'x' * 201), isFalse);
    },
  );

  test(
    'a saved username effect asks the server to repaint past messages',
    () async {
      await login();
      await auth.updateNameColor('name-color-mint');
      expect(
        socket.sent.where(
          (sent) => sent.event == SocketEvents.nameColorChanged,
        ),
        isEmpty,
      );

      socket.receive(SocketEvents.generalChannelJoined);
      await auth.updateNameColor('name-color-gold');
      expect(socket.sent.last.event, SocketEvents.nameColorChanged);

      service.onUpdateNameColor = (_) async => throw Exception('refused');
      final sentBefore = socket.sent.length;
      await auth.updateNameColor(null);
      expect(socket.sent.skip(sentBefore).map((s) => s.event), isEmpty);
    },
  );

  test('a rename is used by the next message, on the same session', () async {
    await login();
    final session = chat.chat;
    socket.receive(SocketEvents.generalChannelJoined);
    await auth.updateUsername('renamed');
    expect(chat.username, 'renamed');
    expect(chat.chat, same(session));
    expect(chat.canSend, isTrue);
  });

  test('rejection disables sends and retry uses the latest token', () async {
    await login();
    socket.receive(SocketEvents.generalChannelJoinRejected);
    expect(chat.canSend, isFalse);
    expect(chat.error, ChatSessionErrorCode.joinRejected);
    service.accessToken = 'refreshed-token';
    await chat.retry();
    expect(socket.sent.last.data, {'accessToken': 'refreshed-token'});
    socket.receive(SocketEvents.generalChannelJoined);
    expect(chat.canSend, isTrue);
    socket.connected = false;
    socket.receive('disconnect');
    expect(chat.chat!.send('general', chat.username!, 'offline'), isFalse);
    await socket.connect();
    expect(socket.sent.last.data, {'accessToken': 'refreshed-token'});
    expect(chat.canSend, isFalse);
    socket.receive(SocketEvents.generalChannelJoined);
    expect(chat.canSend, isTrue);
  });

  test('uses a renamed profile immediately without reconnecting', () async {
    await login();
    socket.receive(SocketEvents.generalChannelJoined);

    expect(await auth.updateUsername('NouveauNom'), isTrue);

    expect(chat.username, 'NouveauNom');
    expect(chat.canSend, isTrue);
  });

  test(
    'logout closes the socket and ignores callbacks from the old account',
    () async {
      await login();
      final lateAcks = List.of(
        socket.handlers[SocketEvents.generalChannelJoined]!,
      );
      final oldChat = chat.chat!;
      ActiveRoom.instance.current.value = const ActiveRoomInfo(
        roomId: 'old-room',
        playerName: 'old-player',
      );
      await auth.logout();
      expect(chat.chat, isNull);
      expect(chat.username, isNull);
      expect(ActiveRoom.instance.current.value, isNull);
      expect(socket.disconnectCalls, 1);
      expect(socket.handlers, isEmpty);
      expect(oldChat.send('general', 'testName', 'late'), isFalse);
      service.onLogin = () async => const UserProfile(
        id: 'second-id',
        username: 'secondTestName',
        avatar: 'assets/images/avatar2.webp',
        isOnline: true,
        tutorialCompleted: true,
      );
      service.accessToken = 'second-token';
      await login();
      for (final lateAck in lateAcks) {
        lateAck(null);
      }
      expect(chat.canSend, isFalse);
      expect(chat.username, 'secondTestName');
      socket.receive(SocketEvents.generalChannelJoined);
      expect(
        chat.chat!.send('general', chat.username!, 'Nouveau compte'),
        isTrue,
      );
      expect(socket.sent.last.data['message']['sender'], 'secondTestName');
    },
  );

  test('late connection failure cannot affect the next account', () async {
    final pending = Completer<void>();
    socket.onConnect = () => pending.future;
    await login();
    await auth.logout();
    socket.onConnect = null;
    await login();
    socket.receive(SocketEvents.generalChannelJoined);
    pending.completeError(StateError('old transport'));
    await Future<void>.delayed(Duration.zero);
    expect(chat.canSend, isTrue);
    expect(chat.error, isNull);
  });

  testWidgets('missing acknowledgement times out and disables sends', (
    tester,
  ) async {
    await login();
    await tester.pump(const Duration(seconds: 11));
    expect(chat.error, ChatSessionErrorCode.notResponding);
    socket.receive(SocketEvents.generalChannelJoined);
    expect(chat.canSend, isFalse);
  });

  test(
    'leaving the game list preserves the authenticated chat socket',
    () async {
      await login();
      socket.receive(SocketEvents.generalChannelJoined);
      final games = AvailableGamesService(appSocket: socket);
      await games.connect();
      await games.dispose();
      expect(socket.disconnectCalls, 0);
      expect(chat.canSend, isTrue);
      expect(
        socket.sent.where(
          (event) => event.event == SocketEvents.joinGeneralChannel,
        ),
        hasLength(1),
      );
    },
  );

  test(
    'filters received messages by channel and detaches listeners on logout',
    () async {
      await login();
      final messages = <String>[];
      final sub = chat.chat!.messages.listen((m) => messages.add(m.content));
      addTearDown(sub.cancel);
      final lateMessage = socket.handlers[SocketEvents.receiveMessage]!.single;
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'party',
        'message': {'content': 'party'},
      });
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'general',
        'message': {'content': 'general'},
      });
      await Future<void>.delayed(Duration.zero);
      expect(messages, ['general']);
      await auth.logout();
      lateMessage({
        'roomId': 'general',
        'message': {'content': 'old'},
      });
      await Future<void>.delayed(Duration.zero);
      expect(messages, ['general']);
    },
  );
}
