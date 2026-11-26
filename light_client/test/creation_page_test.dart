import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/creation/creation_page.dart';
import 'package:flutter_application_1/features/creation/data/visible_maps_service.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';

String _mapsJson(String name, String state) =>
    '[{"_id":"1","name":"$name","size":10,"mode":"Classique","state":"$state"}]';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  Future<void> pumpPage(
    WidgetTester tester,
    VisibleMapsService service,
    FakeAppSocket socket,
  ) async {
    await tester.binding.setSurfaceSize(const Size(1600, 1200));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final auth = AuthState(service: FakeAuthService());
    addTearDown(auth.dispose);
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: CreationPage(mapsService: service, appSocket: socket),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('reloads the list when maps.changed arrives (3.6.2.26)', (
    tester,
  ) async {
    var calls = 0;
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async {
        calls++;
        return http.Response(
          _mapsJson(calls == 1 ? 'Avant' : 'Apres', 'public'),
          200,
        );
      }),
    );
    final socket = FakeAppSocket()..connected = true;

    await pumpPage(tester, service, socket);
    expect(find.text('Avant'), findsOneWidget);

    socket.receive(SocketEvents.mapsChanged);
    await tester.pumpAndSettle();

    expect(find.text('Apres'), findsOneWidget);
    expect(find.text('Avant'), findsNothing);
  });

  testWidgets('a change announced during a fetch is not lost', (tester) async {
    var calls = 0;
    final gate = Completer<void>();
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async {
        calls++;
        // The first live reload is held until the test releases it.
        if (calls == 2) await gate.future;
        return http.Response(_mapsJson('Version $calls', 'public'), 200);
      }),
    );
    final socket = FakeAppSocket()..connected = true;

    await pumpPage(tester, service, socket);
    socket.receive(SocketEvents.mapsChanged); // starts reload #2 (held)
    await tester.pump();
    socket.receive(SocketEvents.mapsChanged); // arrives while #2 is in flight
    gate.complete();
    await tester.pumpAndSettle();

    expect(calls, 3);
    expect(find.text('Version 3'), findsOneWidget);
  });

  testWidgets('shows the state of each map', (tester) async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient(
        (_) async => http.Response(_mapsJson('Station', 'shared'), 200),
      ),
    );

    await pumpPage(tester, service, FakeAppSocket()..connected = true);

    expect(find.text('Privé-partagé'), findsOneWidget);
  });

  testWidgets('asks who may join only after a map is selected', (tester) async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient(
        (_) async => http.Response(_mapsJson('Station', 'public'), 200),
      ),
    );

    await pumpPage(tester, service, FakeAppSocket()..connected = true);
    expect(find.text('Choisis une visibilité de partie'), findsNothing);

    await tester.tap(find.text('Station'));
    await tester.pumpAndSettle();

    expect(find.text('Choisis une visibilité de partie'), findsOneWidget);
    expect(find.text('Publique'), findsOneWidget);
    expect(find.text('Amis seulement'), findsOneWidget);
  });

  testWidgets('shows who created each map, or « — » when unknown', (
    tester,
  ) async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient(
        (_) async => http.Response(
          '[{"_id":"1","name":"Station","size":10,"mode":"Classique","ownerUsername":"Elias"},'
          '{"_id":"2","name":"Base","size":10,"mode":"Classique","ownerUsername":null}]',
          200,
        ),
      ),
    );

    await pumpPage(tester, service, FakeAppSocket()..connected = true);

    expect(find.text('Par Elias'), findsOneWidget);
    expect(find.text('Par —'), findsOneWidget);
  });

  testWidgets('tells the user when the session expired', (tester) async {
    final service = VisibleMapsService(
      accessToken: () => null,
      client: MockClient((_) async => http.Response('', 401)),
    );

    await pumpPage(tester, service, FakeAppSocket()..connected = true);

    expect(
      find.text('Votre session a expiré. Veuillez vous reconnecter.'),
      findsOneWidget,
    );
  });

  testWidgets('stops listening when the page is disposed', (tester) async {
    final socket = FakeAppSocket()..connected = true;
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async => http.Response('[]', 200)),
    );

    await pumpPage(tester, service, socket);
    expect(socket.handlers[SocketEvents.mapsChanged], isNotEmpty);

    await tester.pumpWidget(const SizedBox());

    expect(socket.handlers[SocketEvents.mapsChanged] ?? const [], isEmpty);
    expect(socket.disconnectCalls, 0);
  });
}
