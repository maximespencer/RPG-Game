import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_application_1/features/auth/auth_service.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide AuthState;

import 'helpers/fake_session_presence.dart';

const _profiles = '/rest/v1/profiles';
const _delete = '/api/auth/delete-account';
const _updateEmail = '/api/auth/email';
const _logout = '/auth/v1/logout';
const _signup = '/auth/v1/signup';
const _softDelete = '/rest/v1/rpc/soft_delete_own_profile';
const _updateUser = '/auth/v1/user';
const _storagePrefix = '/storage/v1/object/avatars';
const _id = '00000000-0000-4000-8000-000000000001';
const _user = {
  'id': _id,
  'aud': 'authenticated',
  'app_metadata': <String, dynamic>{},
  'user_metadata': <String, dynamic>{},
  'created_at': '2026-01-01T00:00:00Z',
};

void main() {
  late _Fixture fixture;
  setUp(() async {
    fixture = _Fixture();
    addTearDown(fixture.client.dispose);
    addTearDown(fixture.service.dispose);
    addTearDown(fixture.transport.close);
    await fixture.signIn();
  });

  test('updateUsername persists the new username on the profile', () async {
    await fixture.service.updateUsername('newName');
    final request = fixture.requests.firstWhere(
      (request) => request.url.path == _profiles,
    );
    expect(request.method, 'PATCH');
    expect(jsonDecode(request.body), {'username': 'newName'});
    expect(request.url.queryParameters['id'], 'eq.$_id');
  });

  test('updateUsername maps a duplicate-username conflict', () async {
    fixture.handlers[_profiles] = (_) => _dbError(
      '23505',
      'duplicate key violates unique constraint "profiles_username_active_unique_idx"',
    );
    await expectLater(
      fixture.service.updateUsername('taken'),
      _fails(AuthErrorCode.usernameAlreadyUsed),
    );
  });

  test('updateUsername without a session reports profileUnavailable', () async {
    await fixture.service.logout();
    await expectLater(
      fixture.service.updateUsername('newName'),
      _fails(AuthErrorCode.profileUnavailable),
    );
  });

  test('updateAvatarPredefined switches avatar and removes the previous custom photo', () async {
    final result = await fixture.service.updateAvatarPredefined(
      'assets/images/avatar3.webp',
      previousCustomAvatarPath: '$_id/avatar-old.jpg',
    );
    expect(result, (
      avatar: 'assets/images/avatar3.webp',
      customAvatarPath: null,
      customAvatarUrl: null,
    ));
    final update = fixture.requests.firstWhere(
      (request) => request.url.path == _profiles,
    );
    expect(jsonDecode(update.body), {
      'avatar': 'assets/images/avatar3.webp',
      'custom_avatar_path': null,
    });
    final removal = fixture.requests.firstWhere(
      (request) => request.url.path == _storagePrefix,
    );
    expect(removal.method, 'DELETE');
    expect(jsonDecode(removal.body), {
      'prefixes': ['$_id/avatar-old.jpg'],
    });
  });

  test(
    'updateAvatarPredefined without a previous photo does not touch storage',
    () async {
      await fixture.service.updateAvatarPredefined(
        'assets/images/avatar3.webp',
      );
      expect(fixture.paths, isNot(contains(_storagePrefix)));
    },
  );

  test('updateAvatarUploaded uploads to a fresh path and returns its public URL', () async {
    final bytes = Uint8List.fromList([4, 5, 6]);
    final result = await fixture.service.updateAvatarUploaded(bytes);
    final upload = fixture.requests.firstWhere(
      (request) => request.url.path.startsWith('$_storagePrefix/$_id/avatar-'),
    );
    expect(upload.method, 'POST');
    expect(
      String.fromCharCodes(upload.bodyBytes),
      contains(String.fromCharCodes(bytes)),
    );
    expect(result.avatar, isNull);
    expect(
      result.customAvatarPath,
      upload.url.path.substring('$_storagePrefix/'.length),
    );
    expect(
      result.customAvatarUrl,
      'https://auth.example.test/storage/v1/object/public/avatars/${result.customAvatarPath}',
    );
    final profileUpdate = fixture.requests.firstWhere(
      (request) => request.url.path == _profiles,
    );
    expect(jsonDecode(profileUpdate.body), {
      'custom_avatar_path': result.customAvatarPath,
    });
  });

  test(
    'updateAvatarUploaded removes the previous custom photo after success',
    () async {
      await fixture.service.updateAvatarUploaded(
        Uint8List.fromList([1]),
        previousCustomAvatarPath: '$_id/avatar-old.jpg',
      );
      final removal = fixture.requests.firstWhere(
        (request) => request.url.path == _storagePrefix,
      );
      expect(jsonDecode(removal.body), {
        'prefixes': ['$_id/avatar-old.jpg'],
      });
    },
  );

  test('updateAvatarUploaded maps a failed upload', () async {
    fixture.failUpload = true;
    await expectLater(
      fixture.service.updateAvatarUploaded(Uint8List.fromList([1])),
      _fails(AuthErrorCode.avatarUploadFailed),
    );
    expect(fixture.paths, isNot(contains(_profiles)));
  });

  test('updateAvatarUploaded removes the just-uploaded photo if the profile write fails', () async {
    fixture.handlers[_profiles] = (_) => _dbError('42501', 'Permission denied');
    await expectLater(
      fixture.service.updateAvatarUploaded(Uint8List.fromList([1])),
      _fails(AuthErrorCode.serverError),
    );
    final removal = fixture.requests.firstWhere(
      (request) => request.url.path == _storagePrefix,
    );
    expect(removal.method, 'DELETE');
  });

  test('updatePassword updates the account password', () async {
    await fixture.service.updatePassword('NewPassword123!');
    final request = fixture.requests.firstWhere(
      (request) => request.url.path == _updateUser,
    );
    expect(request.method, 'PUT');
    expect(jsonDecode(request.body), {'password': 'NewPassword123!'});
  });

  test('updatePassword maps a weak-password rejection', () async {
    fixture.handlers[_updateUser] = (_) =>
        _json({'error_code': 'weak_password', 'msg': 'Too weak'}, 422);
    await expectLater(
      fixture.service.updatePassword('weak'),
      _fails(AuthErrorCode.invalidPassword),
    );
  });

  test('updateEmail PATCHes our server with a bearer token and the new email', () async {
    await fixture.service.updateEmail('new@example.test');
    final request = fixture.requests.firstWhere(
      (request) => request.url.path == _updateEmail,
    );
    expect(request.method, 'PATCH');
    expect(request.headers['authorization'], 'Bearer ${fixture.token}');
    expect(jsonDecode(request.body), {'email': 'new@example.test'});
  });

  test('updateEmail without a session reports profileUnavailable', () async {
    await fixture.service.logout();
    await expectLater(
      fixture.service.updateEmail('new@example.test'),
      _fails(AuthErrorCode.profileUnavailable),
    );
  });

  test('updateEmail maps a failed server request to serverError', () async {
    fixture.handlers[_updateEmail] = (_) => http.Response('', 500);
    await expectLater(
      fixture.service.updateEmail('new@example.test'),
      _fails(AuthErrorCode.serverError),
    );
  });

  test('deleteAccount soft-deletes the profile, removes the server account, and signs out', () async {
    await fixture.service.deleteAccount();
    expect(fixture.paths, [_softDelete, _delete, _logout]);
    final deletion = fixture.requests[1];
    expect(deletion.method, 'DELETE');
    expect(deletion.headers['authorization'], 'Bearer ${fixture.token}');
    expect(fixture.client.auth.currentSession, isNull);
  });

  test('deleteAccount without a session reports profileUnavailable', () async {
    await fixture.service.logout();
    await expectLater(
      fixture.service.deleteAccount(),
      _fails(AuthErrorCode.profileUnavailable),
    );
  });

  test('deleteAccount surfaces a soft-delete failure without removing the server account', () async {
    fixture.handlers[_softDelete] = (_) => http.Response('', 500);
    await expectLater(
      fixture.service.deleteAccount(),
      _fails(AuthErrorCode.serverError),
    );
    expect(fixture.paths, isNot(contains(_delete)));
    expect(fixture.client.auth.currentSession, isNotNull);
  });

  test(
    'deleteAccount surfaces a failed server deletion and keeps the session',
    () async {
      fixture.handlers[_delete] = (_) => http.Response('', 500);
      await expectLater(
        fixture.service.deleteAccount(),
        _fails(AuthErrorCode.serverError),
      );
      expect(fixture.client.auth.currentSession, isNotNull);
    },
  );

  test('deleteAccount throws if the final local sign-out fails, though the account is already gone', () async {
    fixture.handlers[_logout] = (_) => throw http.ClientException('offline');
    await expectLater(
      fixture.service.deleteAccount(),
      _fails(AuthErrorCode.networkError),
    );
    expect(fixture.paths, [_softDelete, _delete, _logout]);
  });
}

Matcher _fails(AuthErrorCode code) => throwsA(
  isA<AuthServiceException>().having((error) => error.code, 'code', code),
);

http.Response _json(Object? body, [int status = 200]) => http.Response(
  jsonEncode(body),
  status,
  headers: {'content-type': 'application/json'},
);

http.Response _dbError(String code, String message, [int status = 400]) =>
    _json({
      'code': code,
      'message': message,
      'details': null,
      'hint': null,
    }, status);

class _Fixture {
  _Fixture() {
    transport = MockClient((request) async {
      requests.add(request);
      final path = request.url.path;
      final handler = handlers[path];
      final response = handler != null
          ? await handler(request)
          : switch (path) {
              _signup => _json({
                'access_token': token,
                'refresh_token': 'test-refresh-token',
                'expires_in': 3600,
                'token_type': 'bearer',
                'user': _user,
              }),
              _profiles => http.Response('', 204),
              _delete || _logout || _updateEmail => http.Response('', 204),
              _softDelete => _json(null),
              _updateUser => _json(_user),
              _storagePrefix => _json([]),
              _ when path.startsWith('$_storagePrefix/') =>
                failUpload
                    ? http.Response('', 500)
                    : _json({
                        'Key':
                            'avatars/${path.substring('$_storagePrefix/'.length)}',
                      }),
              _ => throw StateError('Unexpected request: $path'),
            };
      return http.Response.bytes(
        response.bodyBytes,
        response.statusCode,
        headers: response.headers,
        request: request,
      );
    });
    client = SupabaseClient(
      'https://auth.example.test',
      'test-public-key',
      httpClient: transport,
      authOptions: AuthClientOptions(
        autoRefreshToken: false,
        pkceAsyncStorage: _MemoryStorage(),
      ),
    );
    service = AuthService(
      client: client,
      rollbackClient: transport,
      serverBaseUrl: 'http://server.example.test:3000/',
      presence: FakeSessionPresence(),
    );
  }

  late final MockClient transport;
  late final SupabaseClient client;
  late final AuthService service;
  final requests = <http.Request>[];
  final handlers = <String, FutureOr<http.Response> Function(http.Request)>{};
  bool failUpload = false;
  final token = [
    base64Url
        .encode(utf8.encode('{"alg":"HS256","typ":"JWT"}'))
        .replaceAll('=', ''),
    base64Url
        .encode(
          utf8.encode(
            jsonEncode({
              'sub': _id,
              'exp':
                  DateTime.now()
                      .add(const Duration(hours: 1))
                      .millisecondsSinceEpoch ~/
                  1000,
            }),
          ),
        )
        .replaceAll('=', ''),
    'test-signature',
  ].join('.');

  List<String> get paths =>
      requests.map((request) => request.url.path).toList();

  /// Establishes a signed-in session directly via the SDK, bypassing
  /// AuthService.register — these tests only care about an authenticated
  /// client, not the registration flow.
  Future<void> signIn() async {
    await client.auth.signUp(
      email: 'test@example.test',
      password: 'Password123!',
    );
    requests.clear();
  }
}

/// Keep the application's PKCE flow, without platform preferences in unit tests.
class _MemoryStorage extends GotrueAsyncStorage {
  final _values = <String, String>{};

  @override
  Future<String?> getItem({required String key}) async => _values[key];

  @override
  Future<void> setItem({required String key, required String value}) async {
    _values[key] = value;
  }

  @override
  Future<void> removeItem({required String key}) async {
    _values.remove(key);
  }
}
