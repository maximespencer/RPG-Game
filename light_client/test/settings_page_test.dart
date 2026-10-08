import 'package:flutter/material.dart';
import 'package:flutter_application_1/main.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
  });

  testWidgets(
    'picking a theme persists it on the account and reflects locally',
    (tester) async {
      await auth.login(identifier: 'testName', password: 'password');
      await tester.pumpWidget(InvasionApp(authState: auth));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('settings-button')));
      await tester.pumpAndSettle();

      // Dark is the default and starts selected.
      expect(
        tester.widget<Icon>(
          find.descendant(
            of: find.byKey(const ValueKey('theme-option-dark')),
            matching: find.byIcon(Icons.radio_button_checked),
          ),
        ),
        isNotNull,
      );

      await tester.tap(find.byKey(const ValueKey('theme-option-light')));
      await tester.pumpAndSettle();

      expect(service.lastTheme, 'light');
      expect(auth.user?.theme, 'light');
      expect(
        find.descendant(
          of: find.byKey(const ValueKey('theme-option-light')),
          matching: find.byIcon(Icons.radio_button_checked),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byKey(const ValueKey('theme-option-dark')),
          matching: find.byIcon(Icons.radio_button_unchecked),
        ),
        findsOneWidget,
      );
    },
  );
}
