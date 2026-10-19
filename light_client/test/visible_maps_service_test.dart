import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_application_1/features/creation/data/visible_map.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:flutter_application_1/features/creation/data/visible_maps_service.dart';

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

  test('reads the state and owner of a map', () {
    final map = VisibleMap.fromJson({
      '_id': '1',
      'name': 'Station',
      'size': 10,
      'mode': 'Classique',
      'state': 'shared',
      'ownerId': 'u1',
      'ownerUsername': 'Elias',
    });
    expect(map.state, 'shared');
    expect(map.ownerId, 'u1');
    expect(map.ownerUsername, 'Elias');
  });

  test('treats a map without a state as public', () {
    final map = VisibleMap.fromJson({
      '_id': '1',
      'name': 'Station',
      'size': 10,
      'mode': 'Classique',
    });
    expect(map.state, 'public');
    expect(map.ownerId, isNull);
    expect(map.ownerUsername, isNull);
  });

  test('loads playable maps with the session token', () async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((request) async {
        expect(request.url.path, '/api/maps/playable');
        expect(request.headers['Authorization'], 'Bearer tok');
        return http.Response(
          '[{"_id":"1","name":"Station","size":10,"mode":"Classique","state":"private","ownerId":"u1"}]',
          200,
        );
      }),
    );
    addTearDown(service.dispose);
    final maps = await service.fetchPlayableMaps();
    // The server already filtered: keep everything it sends, private included.
    expect(maps.single.name, 'Station');
    expect(maps.single.state, 'private');
  });

  test('handles the server empty response', () async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async => http.Response('', 204)),
    );
    addTearDown(service.dispose);
    expect(await service.fetchPlayableMaps(), isEmpty);
  });

  test('handles an empty list', () async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async => http.Response('[]', 200)),
    );
    addTearDown(service.dispose);
    expect(await service.fetchPlayableMaps(), isEmpty);
  });

  test('reports an expired session on 401', () async {
    final service = VisibleMapsService(
      accessToken: () => null,
      client: MockClient((_) async => http.Response('', 401)),
    );
    addTearDown(service.dispose);
    await expectLater(
      service.fetchPlayableMaps(),
      throwsA(
        isA<VisibleMapsException>().having(
          (e) => e.sessionExpired,
          'sessionExpired',
          true,
        ),
      ),
    );
  });

  test('reports server errors instead of an empty map list', () async {
    final service = VisibleMapsService(
      accessToken: () => 'tok',
      client: MockClient((_) async => http.Response('', 500)),
    );
    addTearDown(service.dispose);
    await expectLater(
      service.fetchPlayableMaps(),
      throwsA(
        isA<VisibleMapsException>().having(
          (e) => e.sessionExpired,
          'sessionExpired',
          false,
        ),
      ),
    );
  });
}
