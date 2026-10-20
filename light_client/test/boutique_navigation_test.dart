import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';
import 'package:flutter_application_1/features/friends/friends_scope.dart';
import 'package:flutter_application_1/features/friends/friends_state.dart';
import 'package:flutter_application_1/features/home/home_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_friends.dart';

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeFriendsApi api;
  late FakeAppSocket socket;
  late FakeFriendProfileChanges profileChanges;
  late FriendsState friends;

  setUp(() async {
    authService = FakeAuthService()..accessToken = 'session-token';
    auth = AuthState(service: authService);
    await auth.login(identifier: 'testName', password: 'password');
    api = FakeFriendsApi()
      ..snapshot = const FriendsSnapshot(
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
      );
    socket = FakeAppSocket();
    profileChanges = FakeFriendProfileChanges();
    friends = FriendsState(
      auth: auth,
      api: api,
      socket: socket,
      profileChanges: profileChanges,
    );
  });

  tearDown(() async {
    friends.dispose();
    auth.dispose();
    await authService.events.close();
  });

  testWidgets('tapping the boutique icon from home opens the boutique page', (
    tester,
  ) async {
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: FriendsScope(
          state: friends,
          child: MaterialApp(
            theme: AppTheme.dark(),
            locale: const Locale('en'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const HomePage(),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.byKey(const ValueKey('boutique-button')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('boutique-button')));
    await tester.pumpAndSettle();

    expect(find.text('Boutique'), findsOneWidget);
  });
}
