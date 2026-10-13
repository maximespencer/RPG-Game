import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_application_1/features/creation/data/visible_map.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:flutter_application_1/features/creation/data/visible_maps_service.dart';

import 'helpers/fake_app_socket.dart';

void main() {
  test('accepts numeric and string board sizes from the server', () {
    for (final size in [10, '10']) {
      final map = VisibleMap.fromJson({
        '_id': '1',
        'name': 'test elias',
        'size': size,
        'mode': 'Classique',
      });
      expect(map.size, 10);
    }
  });

  test('loads visible maps from the heavy client endpoint', () async {
    final service = VisibleMapsService(
      client: MockClient((request) async {
        expect(request.url.path, '/api/maps/visible');
        return http.Response(
          '[{"_id":"1","name":"Station","size":10,"mode":"Classique","isVisible":true}]',
          200,
        );
      }),
    );
    addTearDown(service.dispose);
    final maps = await service.fetchVisibleMaps();
    expect(maps.single.name, 'Station');
    expect(maps.single.size, 10);
  });

  test('handles the server empty response', () async {
    final service = VisibleMapsService(
      client: MockClient((_) async => http.Response('', 204)),
    );
    addTearDown(service.dispose);
    expect(await service.fetchVisibleMaps(), isEmpty);
  });

  test('reports server errors instead of an empty map list', () async {
    final service = VisibleMapsService(
      client: MockClient((_) async => http.Response('', 500)),
    );
    addTearDown(service.dispose);
    await expectLater(
      service.fetchVisibleMaps(),
      throwsA(isA<VisibleMapsException>()),
    );
  });

  test('streams visible map updates from the shared socket', () async {
    final socket = FakeAppSocket()..connected = true;
    final service = VisibleMapsService(
      appSocket: socket,
      client: MockClient((_) async => http.Response('', 204)),
    );
    addTearDown(service.dispose);
    await service.watch();

    final update = service.updates.first;
    socket.receive('mapsUpdated', [
      {
        '_id': '1',
        'name': 'Visible',
        'size': 10,
        'mode': 'Classique',
        'isVisible': true,
      },
      {
        '_id': '2',
        'name': 'MasquÃ©e',
        'size': 10,
        'mode': 'Classique',
        'isVisible': false,
      },
    ]);

    expect((await update).map((map) => map.name), ['Visible']);
  });
}
