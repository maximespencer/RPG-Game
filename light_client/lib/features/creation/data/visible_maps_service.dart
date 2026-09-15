import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../../shared/config/server_config.dart';
import 'visible_map.dart';

class VisibleMapsService {
  VisibleMapsService({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  Future<List<VisibleMap>> fetchVisibleMaps() async {
    final response = await _client
        .get(Uri.parse('$serverUrl/api/maps/visible'))
        .timeout(const Duration(seconds: 10));

    if (response.statusCode == 204) return [];
    if (response.statusCode != 200) {
      throw const VisibleMapsException();
    }

    final responseBody = jsonDecode(response.body) as List<dynamic>;
    return responseBody
        .where((map) => (map as Map<String, dynamic>)['isVisible'] != false)
        .map((map) => VisibleMap.fromJson(map as Map<String, dynamic>))
        .toList();
  }

  void dispose() => _client.close();
}

class VisibleMapsException implements Exception {
  const VisibleMapsException();
}
