import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/stats/stats_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

// The end-of-game screen: the CTF flag pickups (SRS 3.5.5.13) and the
// teleportation count (3.5.5.5).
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

  Map<String, dynamic> stats({
    List<String>? flagHolders,
    int? teleportations,
    int pickups = 2,
    int combats = 1,
    int draws = 0,
  }) => {
    'startTime': '2026-10-30T10:00:00.000Z',
    'endTime': '2026-10-30T10:05:00.000Z',
    'nTurns': 12,
    'nTeleportations': teleportations,
    'board': {'tiles': const []},
    'visitedTiles': const [],
    'usedDoors': const [],
    'flagHolders': flagHolders,
    'playersStats': [
      [
        'p1',
        {
          'player': {'characterName': 'Host'},
          'nCombats': combats,
          'nVictories': 1,
          'nDraws': draws,
          'nTotalLostHP': 0,
          'nTotalTakenHP': 3,
          'nFlagPickups': pickups,
          'visitedTiles': const [],
        },
      ],
    ],
  };

  Future<void> open(WidgetTester tester, Map<String, dynamic> gameStats) async {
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
          home: StatsPage(roomId: 'room', appSocket: socket),
        ),
      ),
    );
    await tester.pump();
    socket.receive('sendStats', {'gameStats': gameStats});
    await tester.pump();
  }

  testWidgets('a CTF game shows how many times each player took the flag', (
    tester,
  ) async {
    await open(tester, stats(flagHolders: ['p1'], pickups: 2));

    expect(find.text('Drapeaux\nramassés'), findsOneWidget);
    expect(find.text('2'), findsWidgets);
  });

  testWidgets('a Classic game has no flag pickups column', (tester) async {
    await open(tester, stats());

    expect(find.text('Drapeaux\nramassés'), findsNothing);
  });

  testWidgets('draws have their own column and are not defeats', (
    tester,
  ) async {
    await open(tester, stats(combats: 9, draws: 3));

    expect(find.text('Nombre\nde nuls'), findsOneWidget);
    // 9 combats, 1 victory, 3 draws: 5 defeats.
    final cells = tester
        .widgetList<Text>(find.byType(Text))
        .map((text) => text.data)
        .toList();
    final firstCell = cells.indexOf('9');
    expect(cells.sublist(firstCell, firstCell + 4), ['9', '1', '5', '3']);
  });

  testWidgets('0 teleportations is a count, N/A only without the tiles', (
    tester,
  ) async {
    await open(tester, stats(teleportations: 0));
    expect(find.text('0'), findsWidgets);

    await open(tester, stats());
    expect(find.text('N/A'), findsWidgets);
  });
}
