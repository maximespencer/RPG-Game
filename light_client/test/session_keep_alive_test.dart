import 'package:flutter_application_1/main.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/shared/background/session_keep_alive.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_auth_service.dart';

class _FakeKeepAlive implements SessionKeepAlive {
  final calls = <String>[];

  @override
  Future<void> start() async => calls.add('start');

  @override
  Future<void> stop() async => calls.add('stop');
}

void main() {
  late FakeAuthService service;
  late AuthState auth;
  late _FakeKeepAlive keepAlive;
  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    keepAlive = _FakeKeepAlive();
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
  });

  testWidgets('the session is kept alive exactly while the user is signed in', (
    tester,
  ) async {
    await tester.pumpWidget(InvasionApp(authState: auth, keepAlive: keepAlive));
    expect(keepAlive.calls, isEmpty);

    await auth.login(identifier: 'testName', password: 'password');
    await tester.pump();
    expect(keepAlive.calls, ['start']);

    await auth.logout();
    await tester.pumpAndSettle();
    expect(keepAlive.calls, ['start', 'stop']);
  });

  testWidgets('a failed login never starts the keep-alive', (tester) async {
    service.onLogin = () async => throw StateError('refused');
    await tester.pumpWidget(InvasionApp(authState: auth, keepAlive: keepAlive));

    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpAndSettle();
    expect(keepAlive.calls, isEmpty);
  });
}
