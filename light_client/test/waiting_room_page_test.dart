import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_page.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

// The waiting room's modals must match the heavy client's wait page.
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  late FakeAppSocket socket;
  late FakeAuthService authService;
  late AuthState auth;

  setUp(() {
    socket = FakeAppSocket()..connected = true;
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    addTearDown(authService.events.close);
    addTearDown(auth.dispose);
  });

  Future<void> openRoom(WidgetTester tester) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: WaitingRoomPage(
            session: const GameSession(
              roomId: 'room1',
              maxPlayers: 2,
              playerId: 'p1',
              playerName: 'Bob',
              isOrganizer: false,
            ),
            service: WaitingRoomService(appSocket: socket),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  bool quitSent() => socket.sent.any((m) => m.event == 'playerQuit');

  const leaveWarning =
      'Tu es sur le point de quitter la salle d’attente. Continuer ?';

  testWidgets('logout asks first, like the heavy wait page', (tester) async {
    await openRoom(tester);

    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    expect(find.text(leaveWarning), findsOneWidget);
    expect(find.text('Annuler'), findsOneWidget);
    expect(find.text('Confirmer'), findsOneWidget);
    expect(quitSent(), isFalse);
    expect(authService.logoutCalls, 0);
  });

  testWidgets('Annuler keeps the player in the room', (tester) async {
    await openRoom(tester);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Annuler'));
    await tester.pumpAndSettle();

    expect(find.text(leaveWarning), findsNothing);
    expect(quitSent(), isFalse);
    expect(authService.logoutCalls, 0);
  });

  testWidgets('Confirmer leaves the room, then logs out', (tester) async {
    await openRoom(tester);
    await tester.tap(find.byKey(const ValueKey('logout-button')));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirmer'));
    await tester.pumpAndSettle();

    expect(quitSent(), isTrue);
    expect(authService.logoutCalls, 1);
  });
}
