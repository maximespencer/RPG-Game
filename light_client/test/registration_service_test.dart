import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_application_1/features/auth/auth_service.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/avatar_selection.dart';
import 'package:flutter_application_1/features/auth/registration_result.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide AuthState;

import 'helpers/fake_session_presence.dart';

const _email = '/rest/v1/rpc/check_email_available';
const _username = '/rest/v1/rpc/check_username_available';
const _signup = '/auth/v1/signup';
const _profiles = '/rest/v1/profiles';
const _delete = '/api/auth/delete-account';
const _logout = '/auth/v1/logout';
const _id = '00000000-0000-4000-8000-000000000001';
const _avatarPath = '$_id/avatar.jpg';
const _avatarUpload = '/storage/v1/object/avatars/$_avatarPath';
const _avatarRemove = '/storage/v1/object/avatars';
const _user = {
  'id': _id,
  'aud': 'authenticated',
  'app_metadata': <String, dynamic>{},
  'user_metadata': <String, dynamic>{},
  'created_at': '2026-01-01T00:00:00Z',
};

void main() {
  late _Fixture fixture;
  setUp(() {
    fixture = _Fixture();
    addTearDown(fixture.client.dispose);
    addTearDown(fixture.service.dispose);
    addTearDown(fixture.transport.close);
  });

  test('registration SDK events never authenticate the application', () async {
    final auth = AuthState(service: fixture.service);
    addTearDown(auth.dispose);
    final statuses = <AuthStatus>[];
    auth.addListener(() => statuses.add(auth.status));
    await fixture.register();
    expect(auth.status, AuthStatus.unauthenticated);
    expect(auth.user, isNull);
    expect(statuses, isNot(contains(AuthStatus.authenticated)));
  });

  test(
    'creates the heavy-compatible offline profile then signs out locally',
    () async {
      final result = await fixture.register();

      expect(fixture.paths, [_email, _username, _signup, _profiles, _logout]);
      expect(fixture.requests.map((request) => request.method), [
        'POST',
        'POST',
        'POST',
        'POST',
        'POST',
      ]);
      expect(jsonDecode(fixture.requests[0].body), {
        'p_email': 'test@example.test',
      });
      expect(jsonDecode(fixture.requests[1].body), {'p_username': 'testName'});
      final signupBody = jsonDecode(fixture.requests[2].body) as Map;
      expect(signupBody['email'], 'test@example.test');
      expect(signupBody['password'], ' Password123! ');
      expect(signupBody.containsKey('passwordConfirmation'), isFalse);
      expect(jsonDecode(fixture.requests[3].body), {
        'id': _id,
        'username': 'testName',
        'avatar': 'assets/images/avatar12.webp',
        'custom_avatar_path': null,
      });
      expect(
        fixture.requests[3].headers['authorization'],
        'Bearer ${fixture.token}',
      );
      expect(fixture.requests.last.url.queryParameters['scope'], 'local');
      expect(result.profile.id, _id);
      expect(result.profile.avatar, 'assets/images/avatar12.webp');
      expect(result.profile.isOnline, isFalse);
      expect(result.cleanupCode, isNull);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test(
    'a captured photo is uploaded to storage and its path is persisted',
    () async {
      final bytes = Uint8List.fromList([1, 2, 3]);
      final result = await fixture.service.register(
        email: 'test@example.test',
        username: 'testName',
        password: 'Password123!',
        passwordConfirmation: 'Password123!',
        avatar: CapturedAvatar(bytes),
      );

      final upload = fixture.requests.firstWhere(
        (request) => request.url.path == _avatarUpload,
      );
      expect(upload.method, 'POST');
      // Storage uploads go out as multipart/form-data, so the raw file
      // bytes are a substring of the encoded body, not the whole of it.
      expect(
        String.fromCharCodes(upload.bodyBytes),
        contains(String.fromCharCodes(bytes)),
      );
      expect(upload.headers['content-type'], contains('multipart/form-data'));

      final profileBody =
          jsonDecode(
                fixture.requests.firstWhere(
                  (request) => request.url.path == _profiles,
                ).body,
              )
              as Map;
      expect(profileBody['custom_avatar_path'], _avatarPath);
      // profiles.avatar is NOT NULL: still gets a predefined fallback.
      expect(profileBody['avatar'], isNotEmpty);
      expect(result.profile.id, _id);
      expect(
        result.profile.customAvatarUrl,
        'https://auth.example.test/storage/v1/object/public/avatars/$_avatarPath',
      );
      expect(fixture.paths, isNot(contains(_avatarRemove)));
    },
  );

  test(
    'a failed photo upload rolls back without inserting a profile',
    () async {
      fixture.handlers[_avatarUpload] = (_) => http.Response('', 500);
      await expectLater(
        fixture.service.register(
          email: 'test@example.test',
          username: 'testName',
          password: 'Password123!',
          passwordConfirmation: 'Password123!',
          avatar: CapturedAvatar(Uint8List.fromList([1, 2, 3])),
        ),
        _fails(AuthErrorCode.avatarUploadFailed),
      );
      expect(fixture.paths, isNot(contains(_profiles)));
      expect(fixture.paths, contains(_delete));
      expect(fixture.paths, isNot(contains(_avatarRemove)));
    },
  );

  test(
    'a profile failure after a successful photo upload also removes it',
    () async {
      fixture.handlers[_profiles] = (_) =>
          _dbError('42501', 'Permission denied');
      await expectLater(
        fixture.service.register(
          email: 'test@example.test',
          username: 'testName',
          password: 'Password123!',
          passwordConfirmation: 'Password123!',
          avatar: CapturedAvatar(Uint8List.fromList([1, 2, 3])),
        ),
        _fails(AuthErrorCode.profileCreationFailed),
      );
      final removal = fixture.requests.firstWhere(
        (request) => request.url.path == _avatarRemove,
      );
      expect(removal.method, 'DELETE');
      expect(jsonDecode(removal.body), {
        'prefixes': [_avatarPath],
      });
      expect(fixture.paths, contains(_delete));
    },
  );

  test(
    'availability methods return booleans and preserve submitted strings',
    () async {
      fixture.handlers[_username] = (_) => _json(false);
      expect(
        await fixture.service.checkEmailAvailable('TEST@example.test'),
        isTrue,
      );
      expect(
        await fixture.service.checkUsernameAvailable(' testName '),
        isFalse,
      );
      expect(jsonDecode(fixture.requests[0].body), {
        'p_email': 'TEST@example.test',
      });
      expect(jsonDecode(fixture.requests[1].body), {
        'p_username': ' testName ',
      });
    },
  );

  for (final path in [_email, _username]) {
    test('duplicate from $path prevents Auth creation', () async {
      fixture.handlers[path] = (_) => _json(false);
      await expectLater(
        fixture.register(),
        _fails(
          path == _email
              ? AuthErrorCode.emailAlreadyUsed
              : AuthErrorCode.usernameAlreadyUsed,
        ),
      );
      expect(fixture.paths, path == _email ? [_email] : [_email, _username]);
    });
  }

  test('availability is rechecked when submitting', () async {
    expect(await fixture.service.checkUsernameAvailable('testName'), isTrue);
    fixture.requests.clear();
    fixture.handlers[_username] = (_) => _json(false);
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.usernameAlreadyUsed),
    );
    expect(fixture.paths, [_email, _username]);
  });

  test(
    'network and invalid availability responses are not duplicates',
    () async {
      fixture.handlers[_email] = (_) => throw http.ClientException('offline');
      await expectLater(fixture.register(), _fails(AuthErrorCode.networkError));
      fixture.handlers[_email] = (_) => _json('true');
      await expectLater(fixture.register(), _fails(AuthErrorCode.serverError));
      expect(fixture.paths, [_email, _email]);
    },
  );

  for (final entry in {
    'user_already_exists': AuthErrorCode.emailAlreadyUsed,
    'email_exists': AuthErrorCode.emailAlreadyUsed,
    'weak_password': AuthErrorCode.invalidPassword,
    'email_address_invalid': AuthErrorCode.invalidEmail,
  }.entries) {
    test(
      'maps signup error ${entry.key}, including a duplicate race',
      () async {
        fixture.handlers[_signup] = (_) =>
            _json({'error_code': entry.key, 'msg': 'Signup refused'}, 422);
        await expectLater(fixture.register(), _fails(entry.value));
        expect(fixture.paths, [_email, _username, _signup]);
      },
    );
  }

  test('legacy duplicate Auth message is recognized', () async {
    fixture.handlers[_signup] = (_) =>
        _json({'msg': 'User already registered'}, 400);
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.emailAlreadyUsed),
    );
  });

  test('lost signup response reports potentially partial creation', () async {
    fixture.handlers[_signup] = (_) => throw http.ClientException('offline');
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.networkError, accountMayExist: true),
    );
    expect(fixture.paths, [_email, _username, _signup]);
  });

  test(
    'no signup session reports incomplete creation without anonymous insert',
    () async {
      fixture.handlers[_signup] = (_) => _json(_user);
      await expectLater(
        fixture.register(),
        _fails(AuthErrorCode.emailNotConfirmed, accountMayExist: true),
      );
      expect(fixture.paths, [_email, _username, _signup]);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test('obfuscated existing user is never deleted', () async {
    fixture.handlers[_signup] = (_) => _json({..._user, 'identities': []});
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.emailAlreadyUsed),
    );
    expect(fixture.paths, [_email, _username, _signup]);
  });

  test(
    'profile failure deletes only the newly authenticated account via Nest',
    () async {
      fixture.handlers[_profiles] = (_) =>
          _dbError('42501', 'Permission denied');
      await expectLater(
        fixture.register(),
        _fails(AuthErrorCode.profileCreationFailed),
      );
      expect(fixture.paths, [
        _email,
        _username,
        _signup,
        _profiles,
        _delete,
        _logout,
      ]);
      final deletion = fixture.requests[4];
      expect(deletion.method, 'DELETE');
      expect(
        deletion.url.toString(),
        'http://server.example.test:3000/api/auth/delete-account',
      );
      expect(deletion.headers['authorization'], 'Bearer ${fixture.token}');
      expect(deletion.body, isEmpty);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test('username uniqueness race rolls back; unrelated uniqueness is not a duplicate username', () async {
    fixture.handlers[_profiles] = (_) => _dbError(
      '23505',
      'duplicate key violates unique constraint "profiles_username_active_unique_idx"',
    );
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.usernameAlreadyUsed),
    );
    fixture.handlers[_profiles] = (_) =>
        _dbError('23505', 'duplicate key violates "profiles_pkey"');
    await expectLater(
      fixture.register(),
      _fails(AuthErrorCode.profileCreationFailed),
    );
    expect(fixture.paths.where((path) => path == _delete).length, 2);
  });

  test('network loss during profile insertion also rolls back', () async {
    fixture.handlers[_profiles] = (_) => throw http.ClientException('offline');
    await expectLater(fixture.register(), _fails(AuthErrorCode.networkError));
    expect(fixture.paths, containsAllInOrder([_profiles, _delete, _logout]));
    expect(fixture.client.auth.currentSession, isNull);
  });

  test('rollback and signout failures preserve the profile error and partial state', () async {
    fixture.handlers[_profiles] = (_) => _dbError('42501', 'Permission denied');
    fixture.handlers[_delete] = (_) => http.Response('', 500);
    fixture.handlers[_logout] = (_) => throw http.ClientException('offline');
    await expectLater(
      fixture.register(),
      _fails(
        AuthErrorCode.profileCreationFailed,
        accountMayExist: true,
        rollbackCode: AuthErrorCode.serverError,
        cleanupCode: AuthErrorCode.networkError,
      ),
    );
    expect(fixture.paths, containsAllInOrder([_delete, _logout]));
    expect(fixture.client.auth.currentSession, isNull);
  });

  test(
    'unreachable rollback server is identified and still closes local session',
    () async {
      fixture.handlers[_profiles] = (_) =>
          _dbError('42501', 'Permission denied');
      fixture.handlers[_delete] = (_) => throw http.ClientException('offline');
      await expectLater(
        fixture.register(),
        _fails(
          AuthErrorCode.profileCreationFailed,
          accountMayExist: true,
          rollbackCode: AuthErrorCode.networkError,
        ),
      );
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test('signout failure after creation returns success with a warning, without deletion', () async {
    fixture.handlers[_logout] = (_) => throw http.ClientException('offline');
    final result = await fixture.register();
    expect(result.profile.id, _id);
    expect(result.cleanupCode, AuthErrorCode.networkError);
    expect(fixture.paths, isNot(contains(_delete)));
    expect(fixture.client.auth.currentSession, isNull);
  });

  test('registration preserves an existing session', () async {
    await fixture.client.auth.signUp(
      email: 'test@example.test',
      password: 'Password123!',
    );
    fixture.requests.clear();
    await expectLater(
      fixture.register(),
      throwsA(
        isA<AuthServiceException>().having(
          (error) => error.code,
          'code',
          AuthErrorCode.alreadyLoggedIn,
        ),
      ),
    );
    expect(fixture.requests, isEmpty);
    expect(fixture.client.auth.currentSession?.user.id, _id);
  });

  test(
    'registration excludes concurrent registration, login and logout',
    () async {
      final pending = Completer<http.Response>();
      fixture.handlers[_email] = (_) => pending.future;
      final registration = fixture.register();
      final blocked = throwsA(
        isA<AuthServiceException>().having(
          (error) => error.code,
          'code',
          AuthErrorCode.operationInProgress,
        ),
      );
      await expectLater(fixture.register(), blocked);
      await expectLater(
        fixture.service.login(identifier: 'testName', password: 'Password123!'),
        blocked,
      );
      await expectLater(fixture.service.logout(), blocked);
      pending.complete(_json(true));
      await registration;
      // The lock is released after completion.
      await fixture.service.logout();
      expect(fixture.paths, [_email, _username, _signup, _profiles, _logout]);
    },
  );

  test('invalid fields stop before the first request', () async {
    for (final entry in {
      'email': AuthErrorCode.invalidEmail,
      'username': AuthErrorCode.invalidUsername,
      'password': AuthErrorCode.invalidPassword,
      'passwordConfirmation': AuthErrorCode.passwordMismatch,
      'avatar': AuthErrorCode.invalidAvatar,
    }.entries) {
      final fields = {
        'email': 'test@example.test',
        'username': 'testName',
        'password': 'Password123!',
        'passwordConfirmation': 'Password123!',
        if (entry.key != 'avatar') entry.key: '',
      };
      await expectLater(
        fixture.service.register(
          email: fields['email']!,
          username: fields['username']!,
          password: fields['password']!,
          passwordConfirmation: fields['passwordConfirmation']!,
          avatar: PredefinedAvatar(
            entry.key == 'avatar' ? '' : 'assets/images/avatar1.webp',
          ),
        ),
        throwsA(
          isA<AuthServiceException>().having(
            (e) => e.code,
            'code',
            entry.value,
          ),
        ),
      );
    }
    expect(fixture.requests, isEmpty);
  });
}

Matcher _fails(
  AuthErrorCode code, {
  bool accountMayExist = false,
  AuthErrorCode? rollbackCode,
  AuthErrorCode? cleanupCode,
}) => throwsA(
  isA<RegistrationException>()
      .having((e) => e.code, 'code', code)
      .having((e) => e.accountMayExist, 'accountMayExist', accountMayExist)
      .having((e) => e.rollbackCode, 'rollbackCode', rollbackCode)
      .having((e) => e.cleanupCode, 'cleanupCode', cleanupCode),
);

http.Response _json(Object? body, [int status = 200]) => http.Response(
  jsonEncode(body),
  status,
  headers: {'content-type': 'application/json'},
);
http.Response _dbError(String code, String message) => _json({
  'code': code,
  'message': message,
  'details': null,
  'hint': null,
}, 400);

class _Fixture {
  _Fixture() {
    transport = MockClient((request) async {
      requests.add(request);
      final handler = handlers[request.url.path];
      final response = handler != null
          ? await handler(request)
          : switch (request.url.path) {
              _email || _username => _json(true),
              _signup => _json({
                'access_token': token,
                'refresh_token': 'test-refresh-token',
                'expires_in': 3600,
                'token_type': 'bearer',
                'user': _user,
              }),
              _profiles => http.Response('', 201),
              _delete || _logout => http.Response('', 204),
              _avatarUpload => _json({'Key': 'avatars/$_avatarPath'}),
              _avatarRemove => _json([]),
              _ => throw StateError('Unexpected request: ${request.url}'),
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
  Future<RegistrationResult> register() => service.register(
    email: 'test@example.test',
    username: 'testName',
    password: ' Password123! ',
    passwordConfirmation: ' Password123! ',
    avatar: const PredefinedAvatar('assets/images/avatar12.webp'),
  );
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
