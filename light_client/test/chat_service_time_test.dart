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
}
