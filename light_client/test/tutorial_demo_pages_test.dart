import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_form_page.dart';
import 'package:flutter_application_1/features/chat/active_room.dart';
import 'package:flutter_application_1/features/tutorial/tutorial_demo_pages.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/features/wallet/wallet_scope.dart';
import 'package:flutter_application_1/features/wallet/wallet_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_wallet.dart';

// The tutorial's game steps (SRS 3.10.1.8) show the real character form and
// waiting room without ever reaching the server.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;
  late FakeAuthService authService;
  late AuthState auth;
  late WalletState wallet;

  setUp(() async {
    socket = FakeAppSocket()..connected = true;
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    wallet = WalletState(auth: auth, api: FakeWalletApi(), socket: socket);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
    addTearDown(wallet.dispose);
    await auth.login(identifier: 'testName', password: 'password');
  });

  Finder key(String value) => find.byKey(ValueKey(value));

  Future<void> open(WidgetTester tester, Widget page) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: WalletScope(
          state: wallet,
          child: MaterialApp(
            locale: const Locale('fr'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: page,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'the waiting room shows the player as organizer, ready to start',
    (tester) async {
      await open(tester, const TutorialWaitingRoom());

      // The prefix is apart from the name, which alone carries the name effect.
      expect(find.text('(Moi) '), findsOneWidget);
      expect(find.text(testProfile.username), findsWidgets);
      expect(find.text('Orion'), findsOneWidget);
      expect(key('kick-tutorial-bot'), findsOneWidget);
      expect(key('add-bot'), findsOneWidget);
      expect(
        tester.widget<OutlinedButton>(key('start-game')).onPressed,
        isNotNull,
      );
    },
  );

  testWidgets('the waiting room adds no game channel to the chat', (
    tester,
  ) async {
    await open(tester, const TutorialWaitingRoom());

    expect(ActiveRoom.instance.current.value, isNull);
  });

  test('the waiting room service sends nothing', () async {
    // Its own socket: the wallet already listens on the shared one.
    final socket = FakeAppSocket()..connected = true;
    final service = TutorialWaitingRoomService(const [], appSocket: socket);
    await service.start('tutorial');
    service
      ..startGame('tutorial')
      ..kickPlayer('tutorial', 'tutorial-bot')
      ..addBot('tutorial', BotProfile.aggressive)
      ..setDropInDropOut('tutorial', true)
      ..quit('tutorial')
      ..dispose();

    expect(socket.sent, isEmpty);
    expect(socket.handlers.values.expand((handlers) => handlers), isEmpty);
  });

  test('the character form service listens to nothing', () async {
    final socket = FakeAppSocket()..connected = true;
    final service = TutorialCharacterGameService(appSocket: socket);
    await service.watch();
    await service.prepareJoin('tutorial');
    service.dispose();

    expect(socket.sent, isEmpty);
    expect(socket.handlers.values.expand((handlers) => handlers), isEmpty);
  });

  testWidgets('the character form is the real one, for a new game', (
    tester,
  ) async {
    await open(tester, tutorialCharacterForm());

    expect(find.byType(CharacterFormPage), findsOneWidget);
    expect(find.text('Prix d\'entrée'), findsOneWidget);
  });
}
