import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/friends/block_entry_warning.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'helpers/fake_app_socket.dart';

void main() {
  testWidgets('warning retries entry only after explicit consent', (tester) async {
    final socket = FakeAppSocket();
    await tester.pumpWidget(MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Stack(children: [BlockEntryWarning(socket: socket)]),
    ));
    socket.receive('blockedUsersWarning', {'event': 'joinGame', 'data': {'roomId': 'room', 'blockWarningToken': 'token'}});
    await tester.pump();
    expect(socket.sent, isEmpty);
    expect(find.text('Enter anyway'), findsOneWidget);
    await tester.tap(find.text('Enter anyway'));
    await tester.pump();
    expect(socket.sent.single.event, 'joinGame');
    expect((socket.sent.single.data as Map)['blockWarningToken'], 'token');
  });

  testWidgets('cancel never retries entry and returns from the prejoin form', (tester) async {
    final socket = FakeAppSocket();
    var cancelled = false;
    await tester.pumpWidget(MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Stack(children: [BlockEntryWarning(socket: socket, onCancelPreJoin: () { cancelled = true; })]),
    ));
    socket.receive('blockedUsersWarning', {'event': 'joinRoom', 'data': {'roomId': 'room', 'blockWarningToken': 'token'}});
    await tester.pump();
    await tester.tap(find.text('Cancel'));
    await tester.pump();
    expect(socket.sent.single.event, 'blockedEntryCancelled');
    expect(cancelled, isTrue);
    expect(find.text('Enter anyway'), findsNothing);
  });
}
