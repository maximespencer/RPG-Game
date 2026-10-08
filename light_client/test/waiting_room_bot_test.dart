import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/waiting/waiting_room_service.dart';
import 'package:flutter_application_1/shared/widgets/pixel_dialog.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  test('addBot sends the room and the profile the server expects', () {
    final socket = FakeAppSocket()..connected = true;
    final service = WaitingRoomService(appSocket: socket);

    service.addBot('room1', BotProfile.defensive);

    expect(socket.sent.last.event, 'joinBot');
    expect(socket.sent.last.data, {'roomId': 'room1', 'profile': 'defensive'});
    service.dispose();
  });

  group('showPixelChoice', () {
    Future<BotProfile?> pick(WidgetTester tester, String label) async {
      BotProfile? result;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => TextButton(
              onPressed: () async => result = await showPixelChoice<BotProfile>(
                context,
                message: 'Choisis le profil du joueur virtuel',
                options: {for (final p in BotProfile.values) p.label: p},
              ),
              child: const Text('open'),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      return result;
    }

    testWidgets('returns the chosen profile', (tester) async {
      expect(await pick(tester, 'Agressif'), BotProfile.aggressive);
    });

    testWidgets('returns null when cancelled', (tester) async {
      expect(await pick(tester, 'Annuler'), isNull);
    });
  });
}
