import 'package:supabase_flutter/supabase_flutter.dart';

typedef AccessTokenProvider = String? Function();

/// The server's map API needs the caller's Supabase token (ownership rules).
String? currentAccessToken() {
  try {
    return Supabase.instance.client.auth.currentSession?.accessToken;
  } catch (_) {
    // Supabase not initialised (tests): behave as signed out.
    return null;
  }
}

Map<String, String> bearerHeaders(String? token) =>
    token == null ? const {} : {'Authorization': 'Bearer $token'};
