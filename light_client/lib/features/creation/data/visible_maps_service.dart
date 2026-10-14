import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../../shared/config/server_config.dart';
import '../../../shared/network/auth_headers.dart';
import 'visible_map.dart';

class VisibleMapsService {
  VisibleMapsService({http.Client? client, AccessTokenProvider? accessToken})
    : _client = client ?? http.Client(),
      _accessToken = accessToken ?? currentAccessToken;

  final http.Client _client;
  final AccessTokenProvider _accessToken;

  /// Public, privé-partagé and own maps (3.6.2.17–19): the server filters them
  /// for the session's user, so nothing is filtered here.
  Future<List<VisibleMap>> fetchPlayableMaps() async {
    final response = await _client
        .get(
          Uri.parse('$serverUrl/api/maps/playable'),
          headers: bearerHeaders(_accessToken()),
        )
        .timeout(const Duration(seconds: 10));

    if (response.statusCode == 204) return [];
    if (response.statusCode == 401) {
      throw const VisibleMapsException(sessionExpired: true);
    }
    if (response.statusCode != 200) {
      throw const VisibleMapsException();
    }

    final responseBody = response.body.isEmpty
        ? const <dynamic>[]
        : jsonDecode(response.body) as List<dynamic>;
    return responseBody
        .map((map) => VisibleMap.fromJson(map as Map<String, dynamic>))
        .toList();
  }

  void dispose() => _client.close();
}

class VisibleMapsException implements Exception {
  const VisibleMapsException({this.sessionExpired = false});

  final bool sessionExpired;
}
