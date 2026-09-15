import 'package:flutter/widgets.dart';
import 'package:flutter_application_1/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('displays the Invasion home screen', (WidgetTester tester) async {
    await tester.pumpWidget(const InvasionApp());

    expect(find.text('INVASION'), findsOneWidget);
    expect(find.text('Créer une partie'), findsOneWidget);
    expect(find.text('Joindre une partie'), findsOneWidget);
  });

  testWidgets('navigates to the create page', (WidgetTester tester) async {
    await tester.pumpWidget(const InvasionApp());

    await tester.tap(find.byKey(const ValueKey('create-game-button')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.text('CREER UNE PARTIE'), findsOneWidget);
  });

  testWidgets('navigates to each home action', (WidgetTester tester) async {
    await tester.pumpWidget(const InvasionApp());

    await tester.tap(find.byKey(const ValueKey('join-game-button')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('JOINDRE UNE PARTIE'), findsOneWidget);
  });
}
