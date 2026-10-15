import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../shared/config/server_config.dart';
import '../../shared/network/auth_headers.dart';

class UserGameModeStatistics {
  const UserGameModeStatistics({
    required this.mode,
    required this.gamesPlayed,
    required this.gamesWon,
    required this.averageGameLengthSeconds,
  });

  final String mode;
  final int gamesPlayed;
  final int gamesWon;
  final int averageGameLengthSeconds;

  factory UserGameModeStatistics.fromJson(Map<String, dynamic> json) {
    final mode = json['mode'];
    final gamesPlayed = json['gamesPlayed'];
    final gamesWon = json['gamesWon'];
    final averageGameLengthSeconds = json['averageGameLengthSeconds'];
    if ((mode != 'classic' && mode != 'ctf') ||
        gamesPlayed is! num ||
        gamesWon is! num ||
        averageGameLengthSeconds is! num) {
      throw const FormatException('Invalid user statistics response');
    }
    return UserGameModeStatistics(
      mode: mode as String,
      gamesPlayed: gamesPlayed.toInt(),
      gamesWon: gamesWon.toInt(),
      averageGameLengthSeconds: averageGameLengthSeconds.toInt(),
    );
  }
}

class UserStatisticsService {
  UserStatisticsService({http.Client? client, AccessTokenProvider? accessToken})
    : _client = client ?? http.Client(),
      _accessToken = accessToken ?? currentAccessToken;

  final http.Client _client;
  final AccessTokenProvider _accessToken;

  Future<List<UserGameModeStatistics>> fetchStatistics() async {
    final response = await _client
        .get(
          Uri.parse('$serverUrl/api/user-statistics'),
          headers: bearerHeaders(_accessToken()),
        )
        .timeout(const Duration(seconds: 10));

    if (response.statusCode != 200) throw const UserStatisticsException();

    try {
      final body = jsonDecode(response.body) as List<dynamic>;
      return body
          .map(
            (entry) =>
                UserGameModeStatistics.fromJson(entry as Map<String, dynamic>),
          )
          .toList(growable: false);
    } on FormatException {
      throw const UserStatisticsException();
    } on TypeError {
      throw const UserStatisticsException();
    }
  }

  void dispose() => _client.close();
}

class UserStatisticsException implements Exception {
  const UserStatisticsException();
}
