import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/chat/active_room.dart';
import 'package:flutter_application_1/features/chat/chat_anchor.dart';
import 'package:flutter_application_1/features/chat/chat_shell.dart';
import 'package:flutter_application_1/features/chat/general_chat_session.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('chat keeps its draft, focus and composer above the keyboard', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1280, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    ActiveRoom.instance.current.value = null;
    final socket = FakeAppSocket()..connected = true;
    final authService = FakeAuthService()..accessToken = 'test-token';
    final auth = AuthState(service: authService, socket: socket);
    final session = GeneralChatSession(auth: auth, socket: socket);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
    addTearDown(session.dispose);
    await auth.login(identifier: 'testName', password: 'password');
    socket.receive(SocketEvents.generalChannelJoined);

    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          builder: (context, child) => Overlay.wrap(
            child: Stack(
              fit: StackFit.expand,
              children: [
                child!,
                ChatShell(session: session, socket: socket),
              ],
            ),
          ),
          home: const Scaffold(
            resizeToAvoidBottomInset: false,
            body: Stack(
              children: [
                Positioned(
                  top: 220,
                  right: 6,
                  bottom: 6,
                  width: 320,
                  child: ChatAnchorTarget(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('chat-toggle')));
    await tester.pump(const Duration(milliseconds: 400));
    final input = find.byKey(const ValueKey('chat-input-general'));
    await tester.enterText(input, 'Mon brouillon');
    expect(tester.takeException(), isNull);

    for (final keyboardHeight in [200.0, 400.0, 550.0, 0.0]) {
      tester.view.viewInsets = FakeViewPadding(bottom: keyboardHeight);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      final field = tester.widget<TextField>(input);
      expect(field.controller!.text, 'Mon brouillon');
      expect(field.focusNode!.hasFocus, isTrue);
      expect(
        tester.getRect(input).bottom,
        lessThanOrEqualTo(800 - keyboardHeight),
      );
      expect(tester.takeException(), isNull);
    }

    await tester.tap(find.byKey(const ValueKey('chat-send-general')));
    await tester.pump();
    expect(tester.widget<TextField>(input).controller!.text, isEmpty);
    expect(
      socket.sent.any((message) => message.event == SocketEvents.sendMessage),
      isTrue,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    expect(tester.takeException(), isNull);
  });
}
