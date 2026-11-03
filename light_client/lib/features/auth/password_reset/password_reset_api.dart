import 'dart:convert';

import 'package:http/http.dart' as http;

import '../../../shared/config/server_config.dart';

/// Why the server refused a step (`common/enums/password-reset-error-code.enum`).
/// [unreachable] and [failed] are this client's own: no answer, or an
/// unexpected one.
enum PasswordResetErrorCode {
  resendTooSoon,
  invalidCode,
  expiredCode,
  tooManyAttempts,
  invalidResetToken,
  weakPassword,
  unreachable,
  failed,
}

class PasswordResetException implements Exception {
  const PasswordResetException(this.code, {this.retryAfterSeconds});

  final PasswordResetErrorCode code;

  /// For [PasswordResetErrorCode.resendTooSoon]: the wait the server asks for.
  final int? retryAfterSeconds;
}

/// The forgot-password flow on our server: request a code by email, verify
/// it, then set the new password with the token the verification returns.
/// No session: the user who forgot their password isn't signed in.
class PasswordResetApi {
  PasswordResetApi({http.Client? client, String? baseUrl})
    : _client = client ?? http.Client(),
      _baseUrl = '${baseUrl ?? serverUrl}/api/auth/password-reset';

  final http.Client _client;
  final String _baseUrl;

  static const _serverCodes = {
    'RESEND_TOO_SOON': PasswordResetErrorCode.resendTooSoon,
    'INVALID_CODE': PasswordResetErrorCode.invalidCode,
    'EXPIRED_CODE': PasswordResetErrorCode.expiredCode,
    'TOO_MANY_ATTEMPTS': PasswordResetErrorCode.tooManyAttempts,
    'INVALID_RESET_TOKEN': PasswordResetErrorCode.invalidResetToken,
    'WEAK_PASSWORD': PasswordResetErrorCode.weakPassword,
  };

  Future<void> requestCode(String email) async {
    await _post('request', {'email': email});
  }

  Future<String> verifyCode(String email, String code) async {
    final body = await _post('verify', {'email': email, 'code': code});
    final token = body is Map ? body['resetToken'] : null;
    if (token is! String) {
      throw const PasswordResetException(PasswordResetErrorCode.failed);
    }
    return token;
  }

  Future<void> resetPassword(String resetToken, String password) async {
    await _post('confirm', {'resetToken': resetToken, 'password': password});
  }

  void close() => _client.close();

  Future<Object?> _post(String path, Map<String, String> payload) async {
    final http.Response response;
    try {
      response = await _client.post(
        Uri.parse('$_baseUrl/$path'),
        headers: const {'Content-Type': 'application/json'},
        body: jsonEncode(payload),
      );
    } catch (_) {
      throw const PasswordResetException(PasswordResetErrorCode.unreachable);
    }

    final body = _decode(response.body);
    if (response.statusCode >= 200 && response.statusCode < 300) return body;

    final code = body is Map ? _serverCodes[body['code']] : null;
    final retryAfter = body is Map ? body['retryAfterSeconds'] : null;
    throw PasswordResetException(
      code ?? PasswordResetErrorCode.failed,
      retryAfterSeconds: retryAfter is num ? retryAfter.toInt() : null,
    );
  }

  static Object? _decode(String body) {
    if (body.isEmpty) return null;
    try {
      return jsonDecode(body);
    } on FormatException {
      return null;
    }
  }
}
