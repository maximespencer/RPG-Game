import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/boutique/name_effect_text.dart';
import 'package:flutter_application_1/features/chat/chat_message.dart';
import 'package:flutter_application_1/features/chat/chat_panel.dart';
import 'package:flutter_application_1/features/chat/chat_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';

// 3.4.1.3 (avatar next to the name in the chat) and 3.3.1.13 ("[supprimé]").
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;
  late ChatService chat;

  setUp(() {
    socket = FakeAppSocket()..connected = true;
    chat = ChatService(appSocket: socket)..start('room');
    addTearDown(chat.dispose);
  });

  void receive(String sender, String senderId, String? avatar) =>
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'room',
        'message': {
          'sender': sender,
          'content': 'salut de $sender',
          'time': 't',
          'senderId': senderId,
          'senderAvatar': avatar,
        },
      });

  // CircleAvatar paints its image as a decoration, not an Image widget.
  List<ImageProvider?> senderAvatars(WidgetTester tester) => tester
      .widgetList<CircleAvatar>(
        find.byKey(const ValueKey('chat-sender-avatar')),
      )
      .map((avatar) => avatar.foregroundImage)
      .toList();

  Future<void> openPanel(
    WidgetTester tester, {
    Locale locale = const Locale('fr'),
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: ChatPanel(
            roomId: 'room',
            playerName: 'moi',
            userId: 'u-moi',
            playerAvatar: 'assets/profile-avatars/profile2.webp',
            service: chat,
          ),
        ),
      ),
    );
  }

  test('a sent message carries the account avatar', () {
    chat.send(
      'room',
      'moi',
      'bonjour',
      senderAvatar: 'assets/profile-avatars/profile2.webp',
    );

    final message = (socket.sent.last.data as Map)['message'] as Map;
    expect(message['senderAvatar'], 'assets/profile-avatars/profile2.webp');
    expect(message.containsKey('senderId'), isFalse);
  });

  testWidgets('each message shows its sender avatar', (tester) async {
    await openPanel(tester);
    receive('alice', 'u-alice', 'assets/profile-avatars/profile7.webp');
    await tester.pump();

    expect(senderAvatars(tester), [
      const AssetImage('assets/profile-avatars/profile7.webp'),
    ]);
  });

  for (final width in [180.0, 360.0]) {
    testWidgets('timestamps stay below messages at the right edge at $width', (
      tester,
    ) async {
      tester.view.physicalSize = Size(width, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await openPanel(tester);
      final contents = ['Bonjour\nUn message sur deux lignes', 'x' * 200];
      for (var index = 0; index < contents.length; index++) {
        socket.receive(SocketEvents.receiveMessage, {
          'roomId': 'room',
          'message': {
            'sender': 'UnNomDeJoueurBeaucoupPlusLong',
            'senderId': index == 0 ? 'u-moi' : 'u-autre',
            'content': contents[index],
            'time': '12:34:56',
          },
        });
      }
      await tester.pump();

      for (final content in contents) {
        final text = find.text(content);
        final bubble = find
            .ancestor(of: text, matching: find.byType(Container))
            .first;
        final time = find.descendant(
          of: bubble,
          matching: find.byKey(const ValueKey('chat-message-time')),
        );
        final footer = find
            .ancestor(of: time, matching: find.byType(Align))
            .first;
        expect(
          tester.getRect(time).top,
          greaterThan(tester.getRect(text).bottom),
        );
        expect(tester.getRect(time).right, tester.getRect(footer).right);
        expect(
          tester.getRect(time).right,
          lessThan(tester.getRect(bubble).right),
        );
        expect(tester.takeException(), isNull);
      }
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }

  testWidgets('a deleted account reads "[supprimé]", without its avatar', (
    tester,
  ) async {
    await openPanel(tester);
    receive('alice', 'u-alice', 'assets/profile-avatars/profile7.webp');
    receive('bob', 'u-bob', 'assets/profile-avatars/profile3.webp');
    await tester.pump();

    socket.receive(SocketEvents.senderDeleted, {'userId': 'u-alice'});
    await tester.pump();

    expect(find.text('alice'), findsNothing);
    expect(find.text(ChatMessage.deletedSenderName), findsOneWidget);
    expect(find.text('salut de alice'), findsOneWidget);
    expect(senderAvatars(tester), [
      null,
      const AssetImage('assets/profile-avatars/profile3.webp'),
    ]);
    expect(find.text('bob'), findsOneWidget);
  });

  testWidgets("a sender's new username effect repaints its past messages", (
    tester,
  ) async {
    await openPanel(tester);
    for (final (sender, senderId) in [('alice', 'u-alice'), ('bob', 'u-bob')]) {
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'room',
        'message': {
          'sender': sender,
          'content': 'salut de $sender',
          'time': 't',
          'senderId': senderId,
          'senderNameColor': 'name-color-gold',
        },
      });
    }
    await tester.pump();

    socket.receive(SocketEvents.senderNameColorChanged, {
      'userId': 'u-alice',
      'nameColor': 'name-color-mint',
    });
    await tester.pump();

    final effects = tester
        .widgetList<NameEffectText>(find.byType(NameEffectText))
        .map((name) => (name.text, name.itemId));
    expect(effects, [('alice', 'name-color-mint'), ('bob', 'name-color-gold')]);
  });

  testWidgets('a deleted account reads "[deleted]" in English', (tester) async {
    await openPanel(tester, locale: const Locale('en'));
    receive('alice', 'u-alice', null);
    await tester.pump();

    socket.receive(SocketEvents.senderDeleted, {'userId': 'u-alice'});
    await tester.pump();

    expect(find.text('[deleted]'), findsOneWidget);
    expect(find.text(ChatMessage.deletedSenderName), findsNothing);
  });

  testWidgets('own messages are found by account id, not by name', (
    tester,
  ) async {
    await openPanel(tester);
    // Sent before renaming away from "ancien"; "moi" now belongs to another account.
    receive('ancien', 'u-moi', null);
    receive('moi', 'u-autre', null);
    await tester.pump();

    Alignment alignmentOf(String content) =>
        tester
                .widget<Align>(
                  find
                      .ancestor(
                        of: find.text(content),
                        matching: find.byType(Align),
                      )
                      .first,
                )
                .alignment
            as Alignment;

    expect(alignmentOf('salut de ancien'), Alignment.centerRight);
    expect(alignmentOf('salut de moi'), Alignment.centerLeft);
  });
}
