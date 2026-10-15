import 'dart:convert';

import 'package:flutter_application_1/features/account/user_statistics_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('reads both game modes with the current access token', () async {
    late http.Request request;
    final client = MockClient((incoming) async {
      request = incoming;
      return http.Response(
        jsonEncode([
          {
            'mode': 'classic',
            'gamesPlayed': 4,
            'gamesWon': 2,
            'averageGameLengthSeconds': 125,
          },
          {
            'mode': 'ctf',
            'gamesPlayed': 3,
            'gamesWon': 1,
            'averageGameLengthSeconds': 3661,
          },
        ]),
        200,
      );
    });
    final service = UserStatisticsService(
      client: client,
      accessToken: () => 'token-123',
    );

    final statistics = await service.fetchStatistics();

    expect(request.method, 'GET');
    expect(request.url.path, '/api/user-statistics');
    expect(request.headers['Authorization'], 'Bearer token-123');
    expect(statistics.map((entry) => entry.mode), ['classic', 'ctf']);
    expect(statistics.first.gamesPlayed, 4);
    expect(statistics.last.averageGameLengthSeconds, 3661);
  });

  test('reports a failed server response', () async {
    final service = UserStatisticsService(
      client: MockClient((_) async => http.Response('', 500)),
      accessToken: () => 'token-123',
    );

    await expectLater(
      service.fetchStatistics(),
      throwsA(isA<UserStatisticsException>()),
    );
  });

  test('reports an invalid response shape', () async {
    final service = UserStatisticsService(
      client: MockClient(
        (_) async => http.Response('{"unexpected":true}', 200),
      ),
      accessToken: () => 'token-123',
    );

    await expectLater(
      service.fetchStatistics(),
      throwsA(isA<UserStatisticsException>()),
    );
  });
}
