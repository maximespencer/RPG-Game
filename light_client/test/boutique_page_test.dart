import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/boutique/boutique_page.dart';
import 'package:flutter_application_1/features/boutique/boutique_state.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late BoutiqueState state;

  setUp(() => state = BoutiqueState());

  Finder key(String value) => find.byKey(ValueKey(value));

  Future<void> pumpPage(WidgetTester tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.dark(),
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: BoutiquePage(boutiqueState: state),
      ),
    );
    await tester.pump();
  }

  testWidgets('defaults to the game-avatar section with its 4 items', (
    tester,
  ) async {
    await pumpPage(tester);

    expect(key('boutique-price-game-avatar-nebula'), findsOneWidget);
    expect(key('boutique-price-profile-avatar-golden'), findsNothing);
    expect(
      find.byKey(const ValueKey('boutique-tab-gameAvatar')),
      findsOneWidget,
    );
  });

  testWidgets('switches sections on tab tap', (tester) async {
    await pumpPage(tester);

    await tester.tap(find.byKey(const ValueKey('boutique-tab-profileAvatar')));
    await tester.pump();

    expect(key('boutique-price-profile-avatar-golden'), findsOneWidget);
    expect(key('boutique-price-game-avatar-nebula'), findsNothing);
  });

  testWidgets(
    'tapping the price opens a confirmation instead of buying immediately',
    (tester) async {
      await pumpPage(tester);

      await tester.tap(key('boutique-price-game-avatar-nebula'));
      await tester.pumpAndSettle();

      expect(find.text('Buy Nebula Warrior for 150 coins?'), findsOneWidget);
      expect(state.isOwned('game-avatar-nebula'), isFalse);
    },
  );

  testWidgets('confirming the purchase buys the item and shows Bought', (
    tester,
  ) async {
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(state.isOwned('game-avatar-nebula'), isTrue);
    expect(key('boutique-bought-game-avatar-nebula'), findsOneWidget);
    expect(key('boutique-price-game-avatar-nebula'), findsNothing);
  });

  testWidgets('cancelling the purchase leaves the item unowned', (
    tester,
  ) async {
    await pumpPage(tester);

    await tester.tap(key('boutique-price-game-avatar-nebula'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();

    expect(state.isOwned('game-avatar-nebula'), isFalse);
    expect(key('boutique-price-game-avatar-nebula'), findsOneWidget);
  });
}
