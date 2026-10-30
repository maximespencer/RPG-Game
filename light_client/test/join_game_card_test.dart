import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/join/data/available_game.dart';
import 'package:flutter_application_1/features/join/join_game_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/widgets/map_preview_image.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

// A 1x1 PNG, as the server would send a map preview.
const _preview =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

AvailableGame _game(String roomId, {String? mapImage}) => AvailableGame(
  roomId: roomId,
  mapId: 'map-$roomId',
  organizer: 'Host',
  boardSize: 15,
  playerCount: 1,
  maxPlayers: 4,
  avatarImages: const [],
  mode: 'Classique',
  mapImage: mapImage,
);

// The game cards of "Join a game" show the map being played (SRS 3.5.1.3).
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  Future<void> pumpList(WidgetTester tester, List<AvailableGame> games) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('fr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(body: AvailableGamesList(games: games)),
      ),
    );
    await tester.pump();
  }

  testWidgets('each card shows its map preview', (tester) async {
    await pumpList(tester, [_game('with', mapImage: _preview)]);

    expect(find.byKey(const ValueKey('game-map-preview')), findsOneWidget);
    expect(find.byType(MapPreviewImage), findsOneWidget);
    expect(
      tester.widget<MapPreviewImage>(find.byType(MapPreviewImage)).image,
      _preview,
    );
    expect(
      find.byWidgetPredicate(
        (widget) =>
            widget is Semantics &&
            widget.properties.label == 'Aperçu de la carte de la partie',
      ),
      findsOneWidget,
    );
  });

  testWidgets(
    'a game without a preview keeps an empty frame, so cards line up',
    (tester) async {
      await pumpList(tester, [
        _game('with', mapImage: _preview),
        _game('without'),
      ]);

      final frames = find.byKey(const ValueKey('game-map-preview'));
      expect(frames, findsNWidgets(2));
      expect(find.byType(MapPreviewImage), findsOneWidget);
      expect(tester.getSize(frames.at(0)), tester.getSize(frames.at(1)));
    },
  );

  testWidgets('the cards fit their content with the preview', (tester) async {
    await pumpList(tester, [_game('with', mapImage: _preview)]);

    expect(tester.takeException(), isNull);
    expect(find.text('Host'), findsOneWidget);
  });
}
