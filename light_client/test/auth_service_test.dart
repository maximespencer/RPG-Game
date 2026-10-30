import 'dart:async';
import 'dart:convert';

import 'package:flutter_application_1/features/auth/auth_service.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/auth_service_exception.dart';
import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart' hide AuthState;

import 'helpers/fake_session_presence.dart';

const _resolve = '/rest/v1/rpc/resolve_login_email';
const _token = '/auth/v1/token';
const _claim = '/rest/v1/rpc/claim_session';
const _profiles = '/rest/v1/profiles';
const _release = '/rest/v1/rpc/release_session';
const _logout = '/auth/v1/logout';
const _userId = '00000000-0000-4000-8000-000000000001';
const _profile = {
  'id': _userId,
  'username': 'testName',
  'avatar': 'assets/images/avatar1.webp',
  'is_online': true,
};

void main() {
  late _AuthFixture fixture;

  setUp(() {
    fixture = _AuthFixture();
    addTearDown(fixture.client.dispose);
    addTearDown(fixture.service.dispose);
  });

  test(
    'SDK signedIn does not grant access before claim and profile validation',
    () async {
      final auth = AuthState(service: fixture.service);
      addTearDown(auth.dispose);
      final requested = Completer<void>();
      final profileResponse = Completer<http.Response>();
      fixture.handlers[_profiles] = (_) {
        requested.complete();
        return profileResponse.future;
      };
      final login = auth.login(identifier: 'testName', password: 'password');
      await requested.future;
      expect(fixture.client.auth.currentSession, isNotNull);
      expect(auth.status, AuthStatus.authenticating);
      expect(auth.user, isNull);
      profileResponse.complete(_databaseError('PGRST116', 'No profile'));
      expect(await login, isFalse);
      expect(auth.status, AuthStatus.unauthenticated);
      expect(auth.user, isNull);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test(
    'login follows the heavy client contract and returns the profile',
    () async {
      final profile = await fixture.login();

      expect(profile.id, _userId);
      expect(profile.username, 'testName');
      expect(profile.avatar, 'assets/images/avatar1.webp');
      expect(profile.isOnline, isTrue);
      expect(fixture.presence.connected, isTrue);
      expect(fixture.presence.token, fixture.accessToken);
      expect(fixture.paths, [_resolve, _token, _claim, _profiles]);
      expect(fixture.requests.map((request) => request.method), [
        'POST',
        'POST',
        'POST',
        'GET',
      ]);
      expect(jsonDecode(fixture.requests[0].body), {
        'p_identifier': 'testName',
      });
      expect(
        jsonDecode(fixture.requests[1].body),
        containsPair('email', 'test@example.test'),
      );
      expect(
        jsonDecode(fixture.requests[1].body),
        containsPair('password', ' test password '),
      );
      expect(fixture.requests[1].url.queryParameters['grant_type'], 'password');
      expect(
        fixture.requests[2].headers['authorization'],
        'Bearer ${fixture.accessToken}',
      );
      expect(
        fixture.requests[3].headers['authorization'],
        'Bearer ${fixture.accessToken}',
      );
      expect(fixture.requests[3].url.queryParameters, {
        'select':
            'id,username,avatar,is_online,custom_avatar_path,theme,language,'
            'name_color,tutorial_step,tutorial_completed',
        'id': 'eq.$_userId',
      });
      expect(fixture.client.auth.currentSession?.user.id, _userId);
    },
  );

  test('login resolves a custom avatar path to its public storage URL', () async {
    fixture.handlers[_profiles] = (_) =>
        _json({..._profile, 'custom_avatar_path': '$_userId/avatar.jpg'});
    final profile = await fixture.login();
    expect(
      profile.customAvatarUrl,
      'https://auth.example.test/storage/v1/object/public/avatars/$_userId/avatar.jpg',
    );
  });

  test('login without a custom avatar path leaves it null', () async {
    final profile = await fixture.login();
    expect(profile.customAvatarUrl, isNull);
  });

  test(
    'login waits for server monitoring and releases a refused watch',
    () async {
      final auth = AuthState(service: fixture.service);
      addTearDown(auth.dispose);
      final pending = Completer<void>();
      final started = Completer<void>();
      fixture.presence.onStart = () {
        started.complete();
        return pending.future;
      };
      final login = auth.login(identifier: 'testName', password: 'password');
      await started.future;
      expect(auth.status, AuthStatus.authenticating);
      expect(auth.user, isNull);
      pending.completeError(
        const AuthServiceException(AuthErrorCode.networkError),
      );
      expect(await login, isFalse);
      expect(fixture.paths, contains(_release));
      expect(fixture.client.auth.currentSession, isNull);
      expect(fixture.presence.connected, isFalse);
    },
  );

  test(
    'an interrupted session closes access and leaves release to the server',
    () async {
      final auth = AuthState(service: fixture.service);
      addTearDown(auth.dispose);
      await auth.login(identifier: 'testName', password: 'password');
      final logoutRequested = Completer<void>();
      final logoutResponse = Completer<http.Response>();
      fixture.handlers[_logout] = (_) {
        logoutRequested.complete();
        return logoutResponse.future;
      };
      fixture.presence.interrupt();
      expect(auth.isAuthenticated, isFalse);
      expect(auth.user, isNull);
      expect(auth.error?.code, AuthErrorCode.sessionInterrupted);
      await logoutRequested.future;
      expect(fixture.paths, isNot(contains(_release)));
      expect(fixture.client.auth.currentSession, isNull);
      expect(
        await auth.login(identifier: 'testName', password: 'password'),
        isFalse,
      );
      logoutResponse.complete(http.Response('', 204));
      await Future<void>.delayed(Duration.zero);
      expect(auth.isSigningOut, isFalse);
      expect(
        await auth.login(identifier: 'testName', password: 'password'),
        isTrue,
      );
      expect(fixture.presence.starts, 2);
    },
  );

  test(
    'email login supports resolver fallback and a void claim response',
    () async {
      fixture.handlers[_resolve] = (_) => _json(null);
      fixture.handlers[_claim] = (_) => http.Response('', 204);

      await fixture.service.login(
        identifier: 'test@example.test',
        password: 'x',
      );

      expect(jsonDecode(fixture.requests[0].body), {
        'p_identifier': 'test@example.test',
      });
      expect(
        jsonDecode(fixture.requests[1].body),
        containsPair('email', 'test@example.test'),
      );
      // Existing passwords are not subjected to account creation rules.
      expect(
        jsonDecode(fixture.requests[1].body),
        containsPair('password', 'x'),
      );
    },
  );

  test('empty credentials do not send requests', () async {
    await expectLater(
      fixture.service.login(identifier: '', password: 'x'),
      _failsWith(AuthErrorCode.invalidCredentials),
    );
    await expectLater(
      fixture.service.login(identifier: 'testName', password: ''),
      _failsWith(AuthErrorCode.invalidCredentials),
    );
    expect(fixture.requests, isEmpty);
  });

  for (final entry in {
    'invalid_credentials': AuthErrorCode.invalidCredentials,
    'email_not_confirmed': AuthErrorCode.emailNotConfirmed,
  }.entries) {
    test('maps the Supabase auth error ${entry.key}', () async {
      fixture.handlers[_token] = (_) => _json({
        'error_code': entry.key,
        'msg': 'Authentication refused',
      }, 400);

      await expectLater(fixture.login(), _failsWith(entry.value));

      expect(fixture.paths, [_resolve, _token]);
      expect(fixture.client.auth.currentSession, isNull);
    });
  }

  test(
    'repeated refused claims never release the active client reservation',
    () async {
      fixture.handlers[_claim] = (_) =>
          _databaseError('P0001', 'ACCOUNT_ALREADY_ONLINE');

      for (var attempt = 0; attempt < 2; attempt++) {
        await expectLater(
          fixture.login(),
          _failsWith(AuthErrorCode.alreadyLoggedIn),
        );
        expect(fixture.client.auth.currentSession, isNull);
      }
      expect(fixture.presence.starts, 0);

      expect(fixture.paths, [
        _resolve,
        _token,
        _claim,
        _logout,
        _resolve,
        _token,
        _claim,
        _logout,
      ]);
      for (final request in fixture.requests.where(
        (request) => request.url.path == _logout,
      )) {
        expect(request.url.queryParameters['scope'], 'local');
      }
    },
  );

  test(
    'other database exceptions are not mistaken for an occupied account',
    () async {
      fixture.handlers[_claim] = (_) =>
          _databaseError('P0001', 'Unexpected database failure');

      await expectLater(fixture.login(), _failsWith(AuthErrorCode.serverError));

      expect(fixture.paths, [_resolve, _token, _claim, _logout]);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test(
    'a missing profile reported by claim_session is an explicit profile error',
    () async {
      fixture.handlers[_claim] = (_) =>
          _databaseError('P0001', 'PROFILE_UNAVAILABLE');
      await expectLater(
        fixture.login(),
        _failsWith(AuthErrorCode.profileUnavailable),
      );
      expect(fixture.paths, [_resolve, _token, _claim, _logout]);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test('a failed local sign-out preserves the refused-claim error', () async {
    fixture.handlers[_claim] = (_) =>
        _databaseError('P0001', 'ACCOUNT_ALREADY_ONLINE');
    fixture.handlers[_logout] = (_) => _json({'message': 'Unavailable'}, 503);
    await expectLater(
      fixture.login(),
      _failsWith(
        AuthErrorCode.alreadyLoggedIn,
        cleanupCode: AuthErrorCode.serverError,
      ),
    );
    expect(fixture.paths, [_resolve, _token, _claim, _logout]);
    expect(fixture.client.auth.currentSession, isNull);
  });

  for (final path in [_resolve, _token, _profiles]) {
    test(
      'maps transport failure at $path and cleans up acquired resources',
      () async {
        fixture.handlers[path] = (_) => throw http.ClientException('Offline');

        await expectLater(
          fixture.login(),
          _failsWith(AuthErrorCode.networkError),
        );

        expect(fixture.client.auth.currentSession, isNull);
        expect(fixture.paths.contains(_release), path == _profiles);
        if (path == _profiles) {
          expect(fixture.paths.take(4), [_resolve, _token, _claim, _profiles]);
          // Profile reads may be retried by the SDK before cleanup.
          expect(fixture.paths.skip(4).skipWhile((path) => path == _profiles), [
            _release,
            _logout,
          ]);
        }
      },
    );
  }

  test(
    'an uncertain claim failure does not release an unconfirmed reservation',
    () async {
      fixture.handlers[_claim] = (_) => throw TimeoutException('No response');

      await expectLater(
        fixture.login(),
        _failsWith(AuthErrorCode.networkError),
      );

      expect(fixture.paths, [_resolve, _token, _claim, _logout]);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test(
    'an authentication HTTP 503 is a server error, not a transport error',
    () async {
      fixture.handlers[_token] = (_) => _json({'msg': 'Unavailable'}, 503);

      await expectLater(fixture.login(), _failsWith(AuthErrorCode.serverError));

      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  for (final entry in <String, http.Response>{
    'missing': _databaseError('PGRST116', 'No rows found', 406),
    'malformed': _json({'id': _userId}),
    'wrong user': _json({..._profile, 'id': 'another-user'}),
    'offline': _json({..._profile, 'is_online': false}),
  }.entries) {
    test(
      'a ${entry.key} profile fails login and releases its claimed session',
      () async {
        fixture.handlers[_profiles] = (_) => entry.value;

        await expectLater(
          fixture.login(),
          _failsWith(AuthErrorCode.profileUnavailable),
        );

        expect(fixture.paths, [
          _resolve,
          _token,
          _claim,
          _profiles,
          _release,
          _logout,
        ]);
        expect(fixture.client.auth.currentSession, isNull);
      },
    );
  }

  test(
    'a successful auth response without a session cannot claim a session',
    () async {
      fixture.handlers[_token] = (_) => _json({
        'user': {'id': _userId},
      });

      await expectLater(fixture.login(), _failsWith(AuthErrorCode.serverError));

      expect(fixture.paths, [_resolve, _token]);
      expect(fixture.client.auth.currentSession, isNull);
    },
  );

  test('cleanup failure does not hide the original login failure', () async {
    fixture.handlers[_profiles] = (_) =>
        _databaseError('PGRST116', 'No rows', 406);
    fixture.handlers[_release] = (_) => throw http.ClientException('Offline');

    await expectLater(
      fixture.login(),
      _failsWith(
        AuthErrorCode.profileUnavailable,
        cleanupCode: AuthErrorCode.networkError,
      ),
    );

    expect(fixture.paths.last, _logout);
    expect(fixture.client.auth.currentSession, isNull);
  });

  test('logout releases presence before signing out locally and permits login again', () async {
    await fixture.login();
    fixture.requests.clear();

    await fixture.service.logout();

    expect(fixture.paths, [_release, _logout]);
    expect(fixture.requests.map((request) => request.method), ['POST', 'POST']);
    for (final request in fixture.requests) {
      expect(request.headers['authorization'], 'Bearer ${fixture.accessToken}');
    }
    expect(fixture.requests.last.url.queryParameters['scope'], 'local');
    expect(fixture.client.auth.currentSession, isNull);
    await fixture.service.logout();
    expect(fixture.paths, [_release, _logout]);

    await fixture.login();
    expect(fixture.client.auth.currentSession, isNotNull);
  });

  test('logout without a session is a no-op', () async {
    await fixture.service.logout();
    expect(fixture.requests, isEmpty);
  });

  for (final path in [_release, _logout]) {
    test('logout still clears local tokens if $path fails', () async {
      await fixture.login();
      fixture.requests.clear();
      fixture.handlers[path] = (_) => _json({'message': 'Unavailable'}, 503);

      await expectLater(
        fixture.service.logout(),
        _failsWith(AuthErrorCode.serverError),
      );

      expect(fixture.paths, [_release, _logout]);
      expect(fixture.client.auth.currentSession, isNull);
    });
  }

  test(
    'login with an existing session preserves it without sending requests',
    () async {
      await fixture.login();
      fixture.requests.clear();

      await expectLater(
        fixture.login(),
        _failsWith(AuthErrorCode.alreadyLoggedIn),
      );

      expect(fixture.requests, isEmpty);
      expect(fixture.client.auth.currentSession?.user.id, _userId);
      await fixture.service.logout();
      expect(fixture.paths, [_release, _logout]);
    },
  );

  test(
    'overlapping login and logout cannot interfere with a pending login',
    () async {
      final resolver = Completer<http.Response>();
      fixture.handlers[_resolve] = (_) => resolver.future;
      final pendingLogin = fixture.login();

      await expectLater(
        fixture.login(),
        _failsWith(AuthErrorCode.operationInProgress),
      );
      await expectLater(
        fixture.service.logout(),
        _failsWith(AuthErrorCode.operationInProgress),
      );
      resolver.complete(_json('test@example.test'));

      await pendingLogin;
      expect(fixture.paths, [_resolve, _token, _claim, _profiles]);
      expect(fixture.client.auth.currentSession, isNotNull);
    },
  );
}

Matcher _failsWith(AuthErrorCode code, {AuthErrorCode? cleanupCode}) => throwsA(
  isA<AuthServiceException>()
      .having((error) => error.code, 'code', code)
      .having((error) => error.cleanupCode, 'cleanupCode', cleanupCode),
);

http.Response _json(Object? data, [int status = 200]) => http.Response(
  jsonEncode(data),
  status,
  headers: {'content-type': 'application/json'},
);

http.Response _databaseError(String code, String message, [int status = 400]) =>
    _json({
      'code': code,
      'message': message,
      'details': null,
      'hint': null,
    }, status);

/// Exercise the real SDK serialization and token lifecycle using fake HTTP only.
class _AuthFixture {
  _AuthFixture() {
    client = SupabaseClient(
      'https://auth.example.test',
      'test-public-key',
      httpClient: MockClient((request) async {
        requests.add(request);
        final handler = handlers[request.url.path];
        final response = handler != null
            ? await handler(request)
            : switch (request.url.path) {
                _resolve => _json('test@example.test'),
                _token => _json({
                  'access_token': accessToken,
                  'refresh_token': 'test-refresh-token',
                  'expires_in': 3600,
                  'token_type': 'bearer',
                  'user': {
                    'id': _userId,
                    'aud': 'authenticated',
                    'app_metadata': <String, dynamic>{},
                    'user_metadata': <String, dynamic>{},
                    'created_at': '2026-01-01T00:00:00Z',
                  },
                }),
                _claim => _json('00000000-0000-4000-8000-000000000002'),
                _profiles => _json(_profile),
                _release || _logout => http.Response('', 204),
                _ => throw StateError(
                  'Unexpected request: ${request.url.path}',
                ),
              };
        // PostgREST reads the originating request when decoding a response.
        return http.Response.bytes(
          response.bodyBytes,
          response.statusCode,
          headers: response.headers,
          request: request,
        );
      }),
      authOptions: const AuthClientOptions(autoRefreshToken: false),
    );
    service = AuthService(client: client, presence: presence);
  }

  late final SupabaseClient client;
  late final AuthService service;
  final presence = FakeSessionPresence();
  final requests = <http.Request>[];
  final handlers = <String, FutureOr<http.Response> Function(http.Request)>{};
  final accessToken = [
    base64Url
        .encode(utf8.encode('{"alg":"HS256","typ":"JWT"}'))
        .replaceAll('=', ''),
    base64Url
        .encode(
          utf8.encode(
            jsonEncode({
              'sub': _userId,
              'session_id': '00000000-0000-4000-8000-000000000002',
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

  Future<UserProfile> login() =>
      service.login(identifier: 'testName', password: ' test password ');
}
