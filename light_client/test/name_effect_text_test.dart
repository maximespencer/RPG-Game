import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_application_1/features/boutique/name_effect_text.dart';

Widget _host(String? itemId) => MaterialApp(
  home: Scaffold(
    body: Center(child: NameEffectText('Player One', itemId: itemId)),
  ),
);

void main() {
  testWidgets('no item draws the plain name', (tester) async {
    await tester.pumpWidget(_host(null));

    expect(find.text('Player One'), findsOneWidget);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('an unknown item draws the plain name', (tester) async {
    await tester.pumpWidget(_host('name-color-unknown'));

    expect(find.text('Player One'), findsOneWidget);
    expect(tester.hasRunningAnimations, isFalse);
  });

  for (final itemId in [
    'name-color-gold',
    'name-color-pink',
    'name-color-cyan',
    'name-color-mint',
  ]) {
    testWidgets('$itemId animates the name through its whole loop', (
      tester,
    ) async {
      await tester.pumpWidget(_host(itemId));

      for (var frame = 0; frame < 40; frame++) {
        await tester.pump(const Duration(milliseconds: 100));
      }

      expect(find.text('Player One'), findsOneWidget);
      expect(tester.hasRunningAnimations, isTrue);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('reduced motion holds the effect still', (tester) async {
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(disableAnimations: true),
        child: _host('name-color-mint'),
      ),
    );

    expect(find.text('Player One'), findsOneWidget);
    expect(tester.hasRunningAnimations, isFalse);
  });
}
