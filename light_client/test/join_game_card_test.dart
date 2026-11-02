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

AvailableGame _game(
  String roomId, {
  String? mapImage,
  List<String> avatars = const [],
  List<String> names = const [],
  int maxPlayers = 4,
  bool hasStarted = false,
  bool isFull = false,
}) => AvailableGame(
  roomId: roomId,
  mapId: 'map-$roomId',
  organizer: 'Host',
  boardSize: 15,
  playerCount: avatars.length,
  maxPlayers: maxPlayers,
  avatarImages: avatars,
  playerNames: names,
  mode: 'Classique',
  mapImage: mapImage,
  hasStarted: hasStarted,
  isFull: isFull,
);

// The game cards of "Join a game" show the map being played (SRS 3.5.1.3).
void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  Future<void> pumpList(
    WidgetTester tester,
    List<AvailableGame> games, {
    ValueChanged<AvailableGame>? onJoin,
  }) async {
    tester.view.physicalSize = const Size(2560, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        locale: const Locale('fr'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: AvailableGamesList(games: games, onJoin: onJoin),
        ),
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

  testWidgets('one slot per seat: the character alone, or a free seat', (
    tester,
  ) async {
    await pumpList(tester, [
      _game('room', avatars: ['assets/avatars/avatar1.webp']),
    ]);

    expect(find.text('1 / 4'), findsOneWidget);
    expect(find.byKey(const ValueKey('game-free-seat')), findsNWidgets(3));
    // The character has no frame around it: no more decoration above it than
    // above the player count, which sits in the same section.
    final avatar = find.image(const AssetImage('assets/avatars/avatar1.webp'));
    expect(avatar, findsOneWidget);
    int framesAbove(Finder finder) => find
        .ancestor(of: finder, matching: find.byType(DecoratedBox))
        .evaluate()
        .length;
    expect(
      framesAbove(avatar),
      framesAbove(find.byKey(const ValueKey('game-player-count'))),
    );
  });

  testWidgets('six seats still fit one row', (tester) async {
    await pumpList(tester, [_game('big', maxPlayers: 6)]);

    expect(tester.takeException(), isNull);
    expect(find.byKey(const ValueKey('game-free-seat')), findsNWidgets(6));
  });

  testWidgets('a card with every badge still fits', (tester) async {
    await pumpList(tester, [
      AvailableGame(
        roomId: 'busy',
        mapId: 'map-busy',
        organizer: 'Host',
        boardSize: 20,
        playerCount: 5,
        maxPlayers: 6,
        avatarImages: List.filled(5, 'assets/avatars/avatar1.webp'),
        playerNames: List.filled(5, 'abcdefghijklmno'),
        mode: 'Capture the flag',
        isDropInDropOut: true,
        isFriendsOnly: true,
        entryFee: 50,
        mapImage: _preview,
      ),
    ]);

    expect(tester.takeException(), isNull);
  });

  testWidgets('each player name sits under their character', (tester) async {
    await pumpList(tester, [
      _game(
        'room',
        avatars: ['assets/avatars/avatar1.webp', 'assets/avatars/avatar2.webp'],
        names: ['Host', 'Orion'],
      ),
    ]);

    expect(find.text('Host'), findsNWidgets(2)); // the header and the seat
    expect(find.text('Orion'), findsOneWidget);
    final avatar = tester.getRect(
      find.image(const AssetImage('assets/avatars/avatar2.webp')),
    );
    final name = tester.getRect(find.text('Orion'));
    expect(name.top, greaterThanOrEqualTo(avatar.bottom));
    expect(name.center.dx, closeTo(avatar.center.dx, 1));
  });

  testWidgets('a 15-character name stays on one line, cut with an ellipsis', (
    tester,
  ) async {
    await pumpList(tester, [
      _game(
        'room',
        avatars: List.filled(6, 'assets/avatars/avatar1.webp'),
        names: List.filled(6, 'abcdefghijklmno'),
        maxPlayers: 6,
      ),
    ]);

    expect(tester.takeException(), isNull);
    final name = tester.widget<Text>(find.text('abcdefghijklmno').first);
    expect(name.maxLines, 1);
    expect(name.overflow, TextOverflow.ellipsis);
  });

  testWidgets('each card says whether its game is waiting or in progress', (
    tester,
  ) async {
    await pumpList(tester, [
      _game('waiting', mapImage: _preview),
      _game('live', hasStarted: true),
    ]);

    final status = find.byKey(const ValueKey('game-status'));
    expect(status, findsNWidgets(2));
    expect(
      find.descendant(of: status.at(0), matching: find.text('EN ATTENTE')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: status.at(1), matching: find.text('EN COURS')),
      findsOneWidget,
    );
  });

  testWidgets('an open game says so beside its join button', (tester) async {
    final joined = <String>[];
    await pumpList(tester, [
      _game('open'),
    ], onJoin: (game) => joined.add(game.roomId));

    expect(find.byKey(const ValueKey('game-open')), findsOneWidget);
    expect(find.text('OUVERTE'), findsOneWidget);
    await tester.tap(find.text('Joindre'));
    expect(joined, ['open']);
  });

  testWidgets(
    'a full game shows a locked bar, is dimmed and cannot be joined',
    (tester) async {
      final joined = <String>[];
      await pumpList(tester, [
        _game('full', isFull: true),
      ], onJoin: (game) => joined.add(game.roomId));

      expect(find.byKey(const ValueKey('game-full')), findsOneWidget);
      expect(find.text('COMPLÈTE'), findsOneWidget);
      expect(find.text('Joindre'), findsNothing);
      expect(find.byIcon(Icons.lock), findsOneWidget);
      expect(find.byKey(const ValueKey('game-full-shade')), findsOneWidget);

      await tester.tap(find.text('COMPLÈTE'), warnIfMissed: false);
      await tester.tap(find.text('Host').first, warnIfMissed: false);
      expect(joined, isEmpty);
    },
  );
}
