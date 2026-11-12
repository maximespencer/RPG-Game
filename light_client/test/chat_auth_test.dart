import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_application_1/features/chat/chat_panel.dart';
import 'package:flutter_application_1/features/chat/chat_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/locale/app_locale.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_application_1/shared/widgets/pixel_dialog.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
  late FakeAppSocket socket;
  setUp(() {
    service = FakeAuthService()..accessToken = 'test-token';
    auth = AuthState(service: service);
    socket = FakeAppSocket();
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
  });

  for (final language in ['fr', 'en']) {
    for (final open in [false, true]) {
      testWidgets('notifies a member with chat open=$open in $language', (
        tester,
      ) async {
        service.onLogin = () async => testProfile.copyWith(language: language);
        final previousPlatform = SharedPreferencesAsyncPlatform.instance;
        SharedPreferencesAsyncPlatform.instance =
            InMemorySharedPreferencesAsync.empty();
        addTearDown(
          () => SharedPreferencesAsyncPlatform.instance = previousPlatform,
        );
        final locale = AppLocale();
        addTearDown(locale.dispose);
        await locale.setOption(AppLanguageOption.fromValue(language));
        await auth.login(identifier: 'testName', password: 'password');
        await tester.pumpWidget(
          InvasionApp(authState: auth, chatSocket: socket, appLocale: locale),
        );
        socket.receive(SocketEvents.generalChannelJoined);
        await tester.pump();
        socket.receive(SocketEvents.userChatChannels, {
          'channels': [
            {
              'id': 'user-channel:1',
              'name': 'Amis',
              'isMember': true,
              'isOwner': false,
            },
          ],
        });
        await tester.pump();
        if (open) {
          await tester.tap(find.byKey(const ValueKey('chat-toggle')));
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 350));
          await tester.tap(find.text('Amis'));
          await tester.pump();
          await tester.enterText(
            find.byKey(const ValueKey('chat-input-user-channel:1')),
            'draft',
          );
        }
        socket.receive(SocketEvents.userChatChannelDeleted, {
          'channelId': 'user-channel:1',
        });
        await tester.pump();
        final message = language == 'fr'
            ? 'Le canal « Amis » a été supprimé par son propriétaire.'
            : 'The channel « Amis » has been deleted by its owner.';
        expect(find.text(message), findsOneWidget);
        expect(find.byType(PixelAlertOverlay), findsOneWidget);
        expect(
          find.byKey(const ValueKey('chat-input-user-channel:1')),
          findsNothing,
        );
        await tester.tap(find.text('OK'));
        await tester.pump();
        expect(find.text(message), findsNothing);
        await tester.pumpWidget(const SizedBox());
      });
    }
  }

  testWidgets(
    'general chat uses the account name and clears history and drafts on logout',
    (tester) async {
      await tester.pumpWidget(InvasionApp(authState: auth, chatSocket: socket));
      expect(find.byKey(const ValueKey('chat-toggle')), findsNothing);
      await auth.login(identifier: 'testName', password: 'password');
      await tester.pump();
      final input = find.byKey(const ValueKey('chat-input-general'));
      expect(tester.widget<TextField>(input).enabled, isFalse);
      await tester.tap(find.byKey(const ValueKey('chat-toggle')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      socket.receive(SocketEvents.generalChannelJoined);
      await tester.pump();
      expect(tester.widget<TextField>(input).enabled, isTrue);
      await tester.enterText(input, 'Bonjour du léger');
      await tester.tap(find.byKey(const ValueKey('chat-send-general')));
      expect(socket.sent.last.event, SocketEvents.sendMessage);
      expect(socket.sent.last.data['message']['sender'], 'testName');
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'general',
        'message': {
          'sender': 'testName',
          'content': 'Bonjour du léger',
          'time': '12:00:00',
        },
      });
      await tester.pump();
      expect(find.text('Bonjour du léger'), findsOneWidget);
      await tester.enterText(input, 'ancien brouillon');
      await auth.logout();
      await tester.pump();
      expect(find.byKey(const ValueKey('chat-toggle')), findsNothing);
      expect(find.text('Bonjour du léger', skipOffstage: false), findsNothing);
      service.onLogin = () async => const UserProfile(
        id: 'second-id',
        username: 'secondTestName',
        avatar: 'assets/images/avatar2.webp',
        isOnline: true,
        tutorialCompleted: true,
      );
      service.accessToken = 'second-token';
      await auth.login(identifier: 'secondTestName', password: 'password');
      await tester.pump();
      expect(socket.sent.last.data, {'accessToken': 'second-token'});
      expect(tester.widget<TextField>(input).controller!.text, isEmpty);
      expect(find.text('Bonjour du léger', skipOffstage: false), findsNothing);
      socket.receive(SocketEvents.generalChannelJoined);
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('chat-toggle')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      await tester.enterText(input, 'Bonjour du deuxième compte');
      await tester.tap(find.byKey(const ValueKey('chat-send-general')));
      expect(socket.sent.last.data['message']['sender'], 'secondTestName');
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('a tap outside the open drawer closes it', (tester) async {
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpWidget(InvasionApp(authState: auth, chatSocket: socket));
    final toggle = find.byKey(const ValueKey('chat-toggle'));
    final closed = tester.getRect(toggle);
    await tester.tap(toggle);
    await tester.pumpAndSettle(const Duration(milliseconds: 350));
    expect(tester.getRect(toggle).left, lessThan(closed.left));
    await tester.tap(find.byKey(const ValueKey('chat-input-general')));
    await tester.pumpAndSettle(const Duration(milliseconds: 350));
    expect(tester.getRect(toggle).left, lessThan(closed.left));
    await tester.tapAt(const Offset(5, 5));
    await tester.pumpAndSettle(const Duration(milliseconds: 350));
    expect(tester.getRect(toggle).left, closed.left);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'rejected joins show feedback and preserve an unsent draft during interruption',
    (tester) async {
      await auth.login(identifier: 'testName', password: 'password');
      await tester.pumpWidget(InvasionApp(authState: auth, chatSocket: socket));
      await tester.tap(find.byKey(const ValueKey('chat-toggle')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 350));
      socket.receive(SocketEvents.generalChannelJoinRejected);
      await tester.pump();
      expect(find.textContaining('Accès au chat refusé'), findsOneWidget);
      expect(
        tester
            .widget<TextField>(find.byKey(const ValueKey('chat-input-general')))
            .enabled,
        isFalse,
      );
      await tester.tap(find.text('Réessayer'));
      socket.receive(SocketEvents.generalChannelJoined);
      await tester.pump();
      final input = find.byKey(const ValueKey('chat-input-general'));
      await tester.enterText(input, 'brouillon');
      socket.connected = false;
      socket.receive('disconnect');
      await tester.pump();
      expect(tester.widget<TextField>(input).enabled, isFalse);
      expect(tester.widget<TextField>(input).controller!.text, 'brouillon');
      expect(
        socket.sent.where((e) => e.event == SocketEvents.sendMessage),
        isEmpty,
      );
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('does not notify messages visible in the active channel', (
    tester,
  ) async {
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpWidget(InvasionApp(authState: auth, chatSocket: socket));
    socket.receive(SocketEvents.generalChannelJoined);
    await tester.pump();

    void receiveMessage(String content) =>
        socket.receive(SocketEvents.receiveMessage, {
          'roomId': 'general',
          'message': {
            'senderId': 'other-id',
            'sender': 'otherUser',
            'content': content,
            'time': '12:00:00',
          },
        });

    receiveMessage('Non lu');
    await tester.pump();
    expect(find.byKey(const ValueKey('chat-unread-total')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('chat-toggle')));
    await tester.pump();
    expect(find.byKey(const ValueKey('chat-unread-total')), findsNothing);

    receiveMessage('Visible');
    await tester.pump();
    expect(find.byKey(const ValueKey('chat-unread-total')), findsNothing);
    expect(find.byKey(const ValueKey('chat-unread-general')), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'party chat keeps the character name and filters out general messages',
    (tester) async {
      socket.connected = true;
      final chat = ChatService(appSocket: socket)..start('party-id');
      addTearDown(chat.dispose);
      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(
            body: ChatPanel(
              roomId: 'party-id',
              playerName: 'testCharacter',
              service: chat,
            ),
          ),
        ),
      );
      await tester.enterText(
        find.byKey(const ValueKey('chat-input-party-id')),
        'Bonjour partie',
      );
      await tester.tap(find.byKey(const ValueKey('chat-send-party-id')));
      final sentMessage = socket.sent
          .where((event) => event.event == SocketEvents.sendMessage)
          .single;
      expect(sentMessage.data['message']['sender'], 'testCharacter');
      expect(sentMessage.data['roomId'], 'party-id');
      socket.receive(SocketEvents.receiveMessage, {
        'roomId': 'general',
        'message': {'content': 'Autre canal'},
      });
      await tester.pump();
      expect(find.text('Autre canal'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
}
