import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/waiting/virtual_player_dialog.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  test('addBot sends the room and the profile the server expects', () {
    final socket = FakeAppSocket()..connected = true;
    final service = WaitingRoomService(appSocket: socket);

    service.addBot('room1', BotProfile.defensive);

    expect(socket.sent.last.event, 'joinBot');
    expect(socket.sent.last.data, {'roomId': 'room1', 'profile': 'defensive'});
    service.dispose();
  });

  // Same form as the heavy client's virtual-player popup.
  group('showVirtualPlayerForm', () {
    late BotProfile? result;
    late bool closed;

    Future<void> open(WidgetTester tester) async {
      closed = false;
      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () async {
                result = await showVirtualPlayerForm(context);
                closed = true;
              },
              child: const Text('open'),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
    }

    bool saveEnabled(WidgetTester tester) => tester
        .widget<OutlinedButton>(
          find.ancestor(
            of: find.text('Sauvegarder'),
            matching: find.byType(OutlinedButton),
          ),
        )
        .enabled;

    testWidgets('shows the heavy form, Sauvegarder waiting for a profile', (
      tester,
    ) async {
      await open(tester);

      expect(find.text('AJOUT D\'UN JOUEUR VIRTUEL'), findsOneWidget);
      expect(find.text('Veuillez choisir un profil :'), findsOneWidget);
      expect(find.text('Agressif'), findsOneWidget);
      expect(find.text('Défensif'), findsOneWidget);
      expect(find.text('Annuler'), findsNothing);
      expect(saveEnabled(tester), isFalse);
    });

    testWidgets('returns the profile chosen once saved', (tester) async {
      await open(tester);

      await tester.tap(find.text('Agressif'));
      await tester.pump();
      await tester.tap(find.text('Défensif'));
      await tester.pump();
      expect(closed, isFalse);
      expect(saveEnabled(tester), isTrue);

      await tester.tap(find.text('Sauvegarder'));
      await tester.pumpAndSettle();

      expect(closed, isTrue);
      expect(result, BotProfile.defensive);
    });

    testWidgets('a tap outside closes it without a bot', (tester) async {
      await open(tester);
      await tester.tap(find.text('Agressif'));
      await tester.pump();

      await tester.tapAt(const Offset(5, 5));
      await tester.pumpAndSettle();

      expect(closed, isTrue);
      expect(result, isNull);
    });
  });
}
