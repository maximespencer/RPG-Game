import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/chat/chat_panel.dart';
import 'package:flutter_application_1/features/chat/chat_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  testWidgets(
    'blocking masks a displayed message and unblocking displays it again',
    (tester) async {
      final socket = FakeAppSocket()..connected = true;
      final chat = ChatService(appSocket: socket)..start('room');
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ChatPanel(roomId: 'room', playerName: 'Me', service: chat),
          ),
        ),
      );
      final message = {
        'id': 1,
        'senderId': 'peer',
        'sender': 'Bob',
        'content': 'message from Bob',
        'time': '',
      };
      void history(List<Map<String, Object>> messages) =>
          socket.receive(SocketEvents.chatHistoryPage, {
            'roomId': 'room',
            'visibilityVersion':
                (socket.sent.last.data as Map)['visibilityVersion'],
            'messages': messages,
            'hasMore': false,
          });
      history([message]);
      await tester.pump();
      expect(find.text('message from Bob'), findsOneWidget);
      // A pending old message event must not reinsert hidden text after the reset.
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'room',
        'message': message,
      });
      socket.receive(SocketEvents.friendsChanged, {'kind': 'blockingChanged'});
      history([]);
      await tester.pump();
      expect(find.text('message from Bob'), findsNothing);
      socket.receive(SocketEvents.friendsChanged, {'kind': 'blockingChanged'});
      history([message]);
      await tester.pump();
      expect(find.text('message from Bob'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      chat.dispose();
    },
  );
}
