import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../shared/network/auth_headers.dart';
import '../../shared/network/authenticated_api_client.dart';
import 'friends_models.dart';

enum FriendsErrorCode {
  unauthorized,
  badRequest,
  notFound,
  requestAlreadySent,
  requestAlreadyReceived,
  alreadyFriends,
  network,
  server,
}

class FriendsApiException implements Exception {
  const FriendsApiException(this.code);

  final FriendsErrorCode code;
}

abstract interface class FriendsRepository {
  Future<FriendsSnapshot> getSnapshot();
  Future<List<FriendSearchResult>> search(String term);
  Future<FriendRequest> sendRequest(String targetUserId);
  Future<FriendProfile> acceptRequest(String requestId);
  Future<void> rejectRequest(String requestId);
  Future<void> cancelRequest(String requestId);
  Future<void> removeFriend(String friendId);
  Future<List<FriendProfile>> getBlockedUsers();
  Future<void> blockUser(String userId);
  Future<void> unblockUser(String userId);
}

class FriendsApi implements FriendsRepository {
  FriendsApi({AuthenticatedApiClient? client, AccessTokenProvider? accessToken})
    : _client = client ?? AuthenticatedApiClient(accessToken: accessToken),
      _ownsClient = client == null;

  final AuthenticatedApiClient _client;
  final bool _ownsClient;

  @override
  Future<FriendsSnapshot> getSnapshot() async {
    final response = await _request(() => _client.get('/api/friends'));
    _expect(response, 200);
    return FriendsSnapshot.fromJson(_object(response));
  }

  @override
  Future<List<FriendSearchResult>> search(String term) async {
    final response = await _request(
      () => _client.get('/api/friends/search', queryParameters: {'q': term}),
    );
    _expect(response, 200);
    final data = jsonDecode(response.body) as List<dynamic>;
    return List.unmodifiable(
      data.map(
        (item) =>
            FriendSearchResult.fromJson((item as Map).cast<String, dynamic>()),
      ),
    );
  }

  @override
  Future<FriendRequest> sendRequest(String targetUserId) async {
    final response = await _request(
      () => _client.post(
        '/api/friends/requests',
        body: jsonEncode({'targetUserId': targetUserId}),
      ),
    );
    _expect(response, 201);
    return FriendRequest.fromJson(_object(response));
  }

  @override
  Future<FriendProfile> acceptRequest(String requestId) async {
    final response = await _request(
      () => _client.patch('/api/friends/requests/$requestId/accept'),
    );
    _expect(response, 200);
    return FriendProfile.fromJson(_object(response));
  }

  @override
  Future<void> rejectRequest(String requestId) async {
    final response = await _request(
      () => _client.patch('/api/friends/requests/$requestId/reject'),
    );
    _expect(response, 204);
  }

  @override
  Future<void> cancelRequest(String requestId) async {
    final response = await _request(
      () => _client.delete('/api/friends/requests/$requestId'),
    );
    _expect(response, 204);
  }

  @override
  Future<void> removeFriend(String friendId) async {
    final response = await _request(
      () => _client.delete('/api/friends/$friendId'),
    );
    _expect(response, 204);
  }

  @override
  Future<List<FriendProfile>> getBlockedUsers() async {
    final response = await _request(() => _client.get('/api/friends/blocks'));
    _expect(response, 200);
    return (jsonDecode(response.body) as List)
        .map((p) => FriendProfile.fromJson((p as Map).cast<String, dynamic>()))
        .toList();
  }

  @override
  Future<void> blockUser(String userId) async {
    _expect(
      await _request(() => _client.put('/api/friends/blocks/$userId')),
      204,
    );
  }

  @override
  Future<void> unblockUser(String userId) async {
    _expect(
      await _request(() => _client.delete('/api/friends/blocks/$userId')),
      204,
    );
  }

  Future<http.Response> _request(
    Future<http.Response> Function() operation,
  ) async {
    try {
      return await operation();
    } on FriendsApiException {
      rethrow;
    } catch (_) {
      throw const FriendsApiException(FriendsErrorCode.network);
    }
  }

  void _expect(http.Response response, int expectedStatus) {
    if (response.statusCode == expectedStatus) return;
    if (response.statusCode == 401) {
      throw const FriendsApiException(FriendsErrorCode.unauthorized);
    }
    if (response.statusCode == 400) {
      throw const FriendsApiException(FriendsErrorCode.badRequest);
    }
    if (response.statusCode == 404) {
      throw const FriendsApiException(FriendsErrorCode.notFound);
    }
    if (response.statusCode == 409) {
      final code = _errorCode(response);
      throw FriendsApiException(switch (code) {
        'REQUEST_ALREADY_SENT' => FriendsErrorCode.requestAlreadySent,
        'REQUEST_ALREADY_RECEIVED' => FriendsErrorCode.requestAlreadyReceived,
        'ALREADY_FRIENDS' => FriendsErrorCode.alreadyFriends,
        _ => FriendsErrorCode.server,
      });
    }
    throw const FriendsApiException(FriendsErrorCode.server);
  }

  Map<String, dynamic> _object(http.Response response) =>
      (jsonDecode(response.body) as Map).cast<String, dynamic>();

  String? _errorCode(http.Response response) {
    try {
      return _object(response)['code'] as String?;
    } catch (_) {
      return null;
    }
  }

  void dispose() {
    if (_ownsClient) _client.dispose();
  }
}
