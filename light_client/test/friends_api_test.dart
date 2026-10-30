import 'dart:convert';

import 'package:flutter_application_1/features/friends/friends_api.dart';
import 'package:flutter_application_1/shared/network/authenticated_api_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test(
    'loads the snapshot with the bearer token from the configured API',
    () async {
      late http.Request request;
      final httpClient = MockClient((incoming) async {
        request = incoming;
        return http.Response(
          jsonEncode({
            'friends': [
              {
                'id': 'alice-id',
                'username': 'Alice',
                'avatar': 'assets/profile-avatars/profile1.webp',
                'customAvatarPath': null,
                'isOnline': true,
              },
            ],
            'incomingRequests': [],
            'outgoingRequests': [],
          }),
          200,
        );
      });
      final api = FriendsApi(
        client: AuthenticatedApiClient(
          client: httpClient,
          accessToken: () => 'session-token',
          baseUrl: 'https://server.test',
        ),
      );

      final snapshot = await api.getSnapshot();

      expect(request.url.toString(), 'https://server.test/api/friends');
      expect(request.headers['authorization'], 'Bearer session-token');
      expect(snapshot.friends.single.username, 'Alice');
    },
  );

  test(
    'cancels a request with an authenticated DELETE and no response body',
    () async {
      late http.Request request;
      final api = FriendsApi(
        client: AuthenticatedApiClient(
          client: MockClient((incoming) async {
            request = incoming;
            return http.Response('', 204);
          }),
          accessToken: () => 'session-token',
          baseUrl: 'https://server.test',
        ),
      );
      await api.cancelRequest('request-1');
      expect(request.method, 'DELETE');
      expect(request.url.path, '/api/friends/requests/request-1');
      expect(request.headers['authorization'], 'Bearer session-token');
    },
  );

  test('preserves the reverse-request conflict code', () async {
    final api = FriendsApi(
      client: AuthenticatedApiClient(
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({'code': 'REQUEST_ALREADY_RECEIVED'}),
            409,
          ),
        ),
        accessToken: () => 'session-token',
        baseUrl: 'https://server.test',
      ),
    );

    await expectLater(
      api.sendRequest('alice-id'),
      throwsA(
        isA<FriendsApiException>().having(
          (error) => error.code,
          'code',
          FriendsErrorCode.requestAlreadyReceived,
        ),
      ),
    );
  });

  test('rejects paths outside the application API prefix', () {
    final client = AuthenticatedApiClient(
      client: MockClient((_) async => http.Response('', 200)),
      accessToken: () => 'session-token',
      baseUrl: 'https://server.test',
    );

    expect(() => client.get('https://other.test/data'), throwsArgumentError);
  });
}
