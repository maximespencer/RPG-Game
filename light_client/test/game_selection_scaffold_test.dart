import 'package:flutter/material.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/widgets/game_selection_scaffold.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  // Home page with a button that pushes the scaffold, so a pop has somewhere to go.
  Future<void> pumpScaffold(
    WidgetTester tester, {
    VoidCallback? onBack,
    Future<bool> Function()? confirmBack,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('fr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => GameSelectionScaffold(
                  title: 'PAGE',
                  onBack: onBack,
                  confirmBack: confirmBack,
                  child: const Text('content'),
                ),
              ),
            ),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('content'), findsOneWidget);
  }

  testWidgets('Android Back runs the page leave logic before popping', (
    tester,
  ) async {
    var left = 0;
    await pumpScaffold(tester, onBack: () => left++);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(left, 1);
    expect(find.text('content'), findsNothing);
  });

  testWidgets('Android Back stays on the page when the exit is not confirmed', (
    tester,
  ) async {
    var left = 0;
    await pumpScaffold(
      tester,
      onBack: () => left++,
      confirmBack: () async => false,
    );

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(left, 0);
    expect(find.text('content'), findsOneWidget);
  });

  testWidgets('a page without leave logic pops normally', (tester) async {
    await pumpScaffold(tester);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();

    expect(find.text('content'), findsNothing);
  });
}
