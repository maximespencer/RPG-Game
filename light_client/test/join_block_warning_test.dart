import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/character/character_form_page.dart';
import 'package:flutter_application_1/features/character/character_game_service.dart';
import 'package:flutter_application_1/features/friends/block_entry_warning.dart';
import 'package:flutter_application_1/features/join/data/available_game.dart';
import 'package:flutter_application_1/features/join/data/available_games_service.dart';
import 'package:flutter_application_1/features/join/join_game_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

class _Games extends AvailableGamesService {
  final updates = StreamController<List<AvailableGame>>.broadcast();
  @override
  Stream<List<AvailableGame>> get games => updates.stream;
  @override
  Future<void> connect() async {}
  @override
  Future<void> dispose() => updates.close();
}

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  testWidgets(
    'joining warns on game selection and cancelling never opens a character form',
    (tester) async {
      tester.view.physicalSize = const Size(2560, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final socket = FakeAppSocket()..connected = true;
      final games = _Games();
      final service = CharacterGameService(appSocket: socket);
      final auth = AuthState(service: FakeAuthService());
      addTearDown(auth.dispose);
      await tester.pumpWidget(
        AuthScope(
          state: auth,
          child: MaterialApp(
            theme: AppTheme.dark(),
            locale: const Locale('en'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: JoinGamePage(gamesService: games, gameService: service),
            builder: (context, child) => Stack(
              fit: StackFit.expand,
              children: [
                ?child,
                BlockEntryWarning(socket: socket),
              ],
            ),
          ),
        ),
      );
      games.updates.add(const [
        AvailableGame(
          roomId: 'room',
          mapId: 'map',
          organizer: 'Host',
          boardSize: 10,
          playerCount: 1,
          maxPlayers: 4,
          avatarImages: [],
          mode: 'Classique',
        ),
      ]);
      await tester.pump();
      await tester.tap(find.text('Join'));
      await tester.pump();
      expect(socket.sent.last.event, 'checkGameEntry');
      expect(find.byType(CharacterFormPage), findsNothing);
      socket.receive('blockedUsersWarning', {
        'event': 'checkGameEntry',
        'data': {'roomId': 'room', 'blockWarningToken': 'token'},
      });
      await tester.pump();
      expect(find.text('Enter anyway'), findsOneWidget);
      expect(find.byType(CharacterFormPage), findsNothing);
      await tester.tap(find.text('Cancel'));
      await tester.pump();
      expect(socket.sent.last.event, 'blockedEntryCancelled');
      socket.receive('error', {'code': 'ENTRY_CANCELLED'});
      await tester.pump();
      expect(find.byType(JoinGamePage), findsOneWidget);
      expect(find.byType(CharacterFormPage), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
      service.dispose();
    },
  );
}
