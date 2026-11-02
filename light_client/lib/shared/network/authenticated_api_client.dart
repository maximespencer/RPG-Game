import 'package:http/http.dart' as http;

import '../config/server_config.dart';
import 'auth_headers.dart';

/// Small authenticated REST client restricted to this application's NestJS API.
class AuthenticatedApiClient {
  AuthenticatedApiClient({
    AccessTokenProvider? accessToken,
    http.Client? client,
    String? baseUrl,
  }) : _accessToken = accessToken ?? currentAccessToken,
       _client = client ?? http.Client(),
       _ownsClient = client == null,
       _baseUrl = (baseUrl ?? serverUrl).replaceFirst(RegExp(r'/+$'), '');

  final AccessTokenProvider _accessToken;
  final http.Client _client;
  final bool _ownsClient;
  final String _baseUrl;

  Future<http.Response> get(
    String apiPath, {
    Map<String, String>? queryParameters,
  }) => _client
      .get(
        _uri(apiPath, queryParameters),
        headers: bearerHeaders(_accessToken()),
      )
      .timeout(const Duration(seconds: 10));

  Future<http.Response> post(String apiPath, {Object? body}) => _client
      .post(_uri(apiPath), headers: _jsonHeaders(), body: body)
      .timeout(const Duration(seconds: 10));

  Future<http.Response> put(String apiPath) => _client
      .put(_uri(apiPath), headers: _jsonHeaders())
      .timeout(const Duration(seconds: 10));

  Future<http.Response> patch(String apiPath, {Object? body}) => _client
      .patch(_uri(apiPath), headers: _jsonHeaders(), body: body)
      .timeout(const Duration(seconds: 10));

  Future<http.Response> delete(String apiPath) => _client
      .delete(_uri(apiPath), headers: bearerHeaders(_accessToken()))
      .timeout(const Duration(seconds: 10));

  Uri _uri(String apiPath, [Map<String, String>? queryParameters]) {
    if (!apiPath.startsWith('/api/')) {
      throw ArgumentError.value(apiPath, 'apiPath', 'Must start with /api/');
    }
    return Uri.parse('$_baseUrl$apiPath').replace(
      queryParameters: queryParameters?.isEmpty ?? true
          ? null
          : queryParameters,
    );
  }

  Map<String, String> _jsonHeaders() => {
    ...bearerHeaders(_accessToken()),
    'Content-Type': 'application/json',
  };

  void dispose() {
    if (_ownsClient) _client.close();
  }
}
