import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/auth/password_reset/forgot_password_page.dart';
import 'package:flutter_application_1/features/auth/password_reset/password_reset_api.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'helpers/fake_auth_service.dart';

const _email = 'player@test.com';
const _strongPassword = 'NewPass1!';

class FakePasswordResetApi implements PasswordResetApi {
  final requestedEmails = <String>[];
  final verifiedCodes = <String>[];
  final resets = <(String, String)>[];
  PasswordResetException? requestFailure;
  PasswordResetException? verifyFailure;
  PasswordResetException? resetFailure;

  @override
  Future<void> requestCode(String email) async {
    requestedEmails.add(email);
    if (requestFailure case final failure?) throw failure;
  }

  @override
  Future<String> verifyCode(String email, String code) async {
    verifiedCodes.add(code);
    if (verifyFailure case final failure?) throw failure;
    return 'token-1';
  }

  @override
  Future<void> resetPassword(String resetToken, String password) async {
    resets.add((resetToken, password));
    if (resetFailure case final failure?) throw failure;
  }

  @override
  void close() {}
}

void main() {
  group('PasswordResetApi', () {
    late List<http.Request> requests;

    PasswordResetApi apiAnswering(int status, [Object? body]) {
      requests = [];
      return PasswordResetApi(
        baseUrl: 'http://server.test',
        client: MockClient((request) async {
          requests.add(request);
          return http.Response(body == null ? '' : jsonEncode(body), status);
        }),
      );
    }

    test('posts each step to the server', () async {
      final api = apiAnswering(204);
      await api.requestCode(_email);
      await api.resetPassword('token-1', _strongPassword);

      expect(requests.map((r) => r.url.toString()), [
        'http://server.test/api/auth/password-reset/request',
        'http://server.test/api/auth/password-reset/confirm',
      ]);
      expect(jsonDecode(requests.first.body), {'email': _email});
      expect(jsonDecode(requests.last.body), {
        'resetToken': 'token-1',
        'password': _strongPassword,
      });
    });

    test('returns the reset token of a verified code', () async {
      final api = apiAnswering(200, {'resetToken': 'token-1'});

      expect(await api.verifyCode(_email, '123456'), 'token-1');
      expect(jsonDecode(requests.single.body), {
        'email': _email,
        'code': '123456',
      });
    });

    test('turns a refusal into its code, keeping the wait time', () async {
      final api = apiAnswering(429, {
        'code': 'RESEND_TOO_SOON',
        'retryAfterSeconds': 42,
      });

      await expectLater(
        api.requestCode(_email),
        throwsA(
          isA<PasswordResetException>()
              .having(
                (e) => e.code,
                'code',
                PasswordResetErrorCode.resendTooSoon,
              )
              .having((e) => e.retryAfterSeconds, 'retryAfterSeconds', 42),
        ),
      );
    });

    test('reports an unexpected answer and an unreachable server', () async {
      await expectLater(
        apiAnswering(500, {'message': 'boom'}).verifyCode(_email, '123456'),
        throwsA(
          isA<PasswordResetException>().having(
            (e) => e.code,
            'code',
            PasswordResetErrorCode.failed,
          ),
        ),
      );

      final offline = PasswordResetApi(
        baseUrl: 'http://server.test',
        client: MockClient((_) => throw http.ClientException('offline')),
      );
      await expectLater(
        offline.requestCode(_email),
        throwsA(
          isA<PasswordResetException>().having(
            (e) => e.code,
            'code',
            PasswordResetErrorCode.unreachable,
          ),
        ),
      );
    });
  });

  group('ForgotPasswordPage', () {
    late FakePasswordResetApi api;
    late FakeAuthService service;
    late AuthState auth;
    late bool? popped;

    setUp(() {
      api = FakePasswordResetApi();
      service = FakeAuthService();
      auth = AuthState(service: service);
      popped = null;
      addTearDown(service.events.close);
      addTearDown(auth.dispose);
    });

    Finder key(String value) => find.byKey(ValueKey(value));

    bool enabled(WidgetTester tester, String value) {
      final widget = tester.widget(key(value));
      return switch (widget) {
        ElevatedButton(:final onPressed) => onPressed != null,
        TextButton(:final onPressed) => onPressed != null,
        _ => throw StateError('not a button: $value'),
      };
    }

    Future<void> tap(WidgetTester tester, String value) async {
      await tester.ensureVisible(key(value));
      await tester.tap(key(value));
      await tester.pump();
      await tester.pump();
    }

    Future<void> enter(WidgetTester tester, String name, String text) async {
      await tester.enterText(key(name), text);
      await tester.pump();
    }

    Future<void> closeAlert(WidgetTester tester) async {
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
    }

    Future<void> openPage(WidgetTester tester) async {
      await tester.pumpWidget(
        AuthScope(
          state: auth,
          child: MaterialApp(
            locale: const Locale('fr'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: Builder(
              builder: (context) => TextButton(
                key: const ValueKey('open'),
                onPressed: () async {
                  popped = await Navigator.of(context).push<bool>(
                    MaterialPageRoute(
                      builder: (_) => ForgotPasswordPage(api: api),
                    ),
                  );
                },
                child: const Text('open'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(key('open'));
      await tester.pumpAndSettle();
    }

    Future<void> toCodeStep(WidgetTester tester) async {
      await openPage(tester);
      await enter(tester, 'forgot-email', _email);
      await tap(tester, 'forgot-send-button');
    }

    Future<void> toPasswordStep(WidgetTester tester) async {
      await toCodeStep(tester);
      await enter(tester, 'forgot-code', '123456');
      await tap(tester, 'forgot-verify-button');
    }

    testWidgets('sends a code only for a well-formed email', (tester) async {
      await openPage(tester);

      await enter(tester, 'forgot-email', 'not-an-email');
      expect(enabled(tester, 'forgot-send-button'), isFalse);

      await enter(tester, 'forgot-email', _email);
      await tap(tester, 'forgot-send-button');

      expect(api.requestedEmails, [_email]);
      expect(key('forgot-code'), findsOneWidget);
    });

    testWidgets(
      'goes to the code step when a code was sent recently, with the server wait',
      (tester) async {
        api.requestFailure = const PasswordResetException(
          PasswordResetErrorCode.resendTooSoon,
          retryAfterSeconds: 42,
        );

        await toCodeStep(tester);

        expect(key('forgot-code'), findsOneWidget);
        expect(find.text('Renvoyer le code (0:42)'), findsOneWidget);
        expect(find.text('OK'), findsNothing);
      },
    );

    testWidgets('keeps the reset form closed for a refused code', (
      tester,
    ) async {
      api.verifyFailure = const PasswordResetException(
        PasswordResetErrorCode.invalidCode,
      );
      await toCodeStep(tester);

      await enter(tester, 'forgot-code', '000000');
      await tap(tester, 'forgot-verify-button');

      expect(
        find.text('Code invalide. Vérifiez le dernier code reçu par courriel.'),
        findsOneWidget,
      );
      await closeAlert(tester);
      expect(key('forgot-code'), findsOneWidget);
      expect(key('forgot-password'), findsNothing);
    });

    testWidgets('blocks resending until the 2-minute countdown is over', (
      tester,
    ) async {
      await toCodeStep(tester);

      expect(find.text('Renvoyer le code (2:00)'), findsOneWidget);
      expect(enabled(tester, 'forgot-resend-button'), isFalse);

      await tester.pump(const Duration(seconds: 119));
      expect(find.text('Renvoyer le code (0:01)'), findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
      expect(enabled(tester, 'forgot-resend-button'), isTrue);

      await tap(tester, 'forgot-resend-button');
      expect(api.requestedEmails, hasLength(2));
      await closeAlert(tester);
      expect(find.text('Renvoyer le code (2:00)'), findsOneWidget);
    });

    testWidgets('keeps resend and change email side by side on a phone', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      await toCodeStep(tester);

      expect(
        tester.getCenter(key('forgot-resend-button')).dy,
        tester.getCenter(key('forgot-change-email-button')).dy,
      );
    });

    testWidgets('requires a valid password, entered twice', (tester) async {
      await toPasswordStep(tester);

      await enter(tester, 'forgot-password', 'weak');
      await enter(tester, 'forgot-confirmation', 'weak');
      expect(enabled(tester, 'forgot-submit-button'), isFalse);

      await enter(tester, 'forgot-password', _strongPassword);
      expect(
        find.text('Les mots de passe ne correspondent pas.'),
        findsOneWidget,
      );
      expect(enabled(tester, 'forgot-submit-button'), isFalse);

      await enter(tester, 'forgot-confirmation', _strongPassword);
      expect(enabled(tester, 'forgot-submit-button'), isTrue);
    });

    testWidgets('resets the password, then returns to the login page', (
      tester,
    ) async {
      await toPasswordStep(tester);
      await enter(tester, 'forgot-password', _strongPassword);
      await enter(tester, 'forgot-confirmation', _strongPassword);

      await tap(tester, 'forgot-submit-button');
      await tester.pumpAndSettle();

      expect(api.resets, [('token-1', _strongPassword)]);
      expect(popped, isTrue);
    });

    testWidgets('starts over when the reset token is no longer accepted', (
      tester,
    ) async {
      api.resetFailure = const PasswordResetException(
        PasswordResetErrorCode.invalidResetToken,
      );
      await toPasswordStep(tester);
      await enter(tester, 'forgot-password', _strongPassword);
      await enter(tester, 'forgot-confirmation', _strongPassword);

      await tap(tester, 'forgot-submit-button');
      await closeAlert(tester);

      expect(key('forgot-email'), findsOneWidget);
      expect(popped, isNull);
    });
  });
}
