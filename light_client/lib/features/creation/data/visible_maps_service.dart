import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../../shared/config/server_config.dart';
import '../../../shared/network/app_socket.dart';
import '../../../shared/network/socket_events.dart';
import 'visible_map.dart';

class VisibleMapsService {
  VisibleMapsService({http.Client? client, AppSocket? appSocket})
    : _client = client ?? http.Client(),
      _appSocket = appSocket ?? AppSocket.instance;

  final http.Client _client;
  final AppSocket _appSocket;
  final _updates = StreamController<List<VisibleMap>>.broadcast();
  bool _watching = false;

  Stream<List<VisibleMap>> get updates => _updates.stream;

  Future<void> watch() async {
    if (_watching) return;
    _watching = true;
    _appSocket.on(SocketEvents.mapsUpdated, _handleMapsUpdated);
    try {
      await _appSocket.connect();
    } catch (error, stackTrace) {
      if (!_updates.isClosed) _updates.addError(error, stackTrace);
    }
  }

  Future<List<VisibleMap>> fetchVisibleMaps() async {
    final response = await _client
        .get(Uri.parse('$serverUrl/api/maps/visible'))
        .timeout(const Duration(seconds: 10));

    if (response.statusCode == 204) return [];
    if (response.statusCode != 200) {
      throw const VisibleMapsException();
    }

    final responseBody = jsonDecode(response.body) as List<dynamic>;
    return _visibleMaps(responseBody);
  }

  void _handleMapsUpdated(dynamic payload) {
    try {
      if (payload is! List) throw const FormatException('mapsUpdated invalide');
      if (!_updates.isClosed) _updates.add(_visibleMaps(payload));
    } catch (error, stackTrace) {
      if (!_updates.isClosed) _updates.addError(error, stackTrace);
    }
  }

  List<VisibleMap> _visibleMaps(List<dynamic> maps) => maps
      .whereType<Map>()
      .where((map) => map['isVisible'] != false)
      .map((map) => VisibleMap.fromJson(map.cast<String, dynamic>()))
      .toList(growable: false);

  Future<void> dispose() async {
    if (_watching) {
      _appSocket.off(SocketEvents.mapsUpdated, _handleMapsUpdated);
    }
    _client.close();
    await _updates.close();
  }
}

class VisibleMapsException implements Exception {
  const VisibleMapsException();
}
