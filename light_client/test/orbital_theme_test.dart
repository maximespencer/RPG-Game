import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/shared/theme/app_palette.dart';
import 'package:flutter_application_1/shared/widgets/orbital_background.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  test('orbital text and command labels have readable contrast', () {
    const palette = AppPalette.light;
    for (final background in [
      palette.background,
      palette.surface,
      palette.surfaceBright,
    ]) {
      expect(
        _contrast(palette.onBackground, background),
        greaterThanOrEqualTo(4.5),
      );
      expect(
        _contrast(palette.onBackgroundMuted, background),
        greaterThanOrEqualTo(4.5),
      );
    }
    expect(
      _contrast(palette.onAction, palette.action),
      greaterThanOrEqualTo(4.5),
    );
    expect(
      _contrast(palette.onAction, palette.actionStrong),
      greaterThanOrEqualTo(4.5),
    );
  });

  testWidgets(
    'switching the account theme replaces the decor and restores dark',
    (tester) async {
      tester.view.physicalSize = const Size(1280, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final service = FakeAuthService();
      final auth = AuthState(service: service);
      addTearDown(service.events.close);
      addTearDown(auth.dispose);
      await auth.login(identifier: 'testName', password: 'password');
      const boundaryKey = ValueKey('theme-preview');
      await tester.pumpWidget(
        RepaintBoundary(
          key: boundaryKey,
          child: InvasionApp(authState: auth),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(OrbitalBackground), findsNothing);

      await auth.updateTheme('light');
      await tester.pumpAndSettle();
      expect(find.byType(OrbitalBackground), findsOneWidget);
      expect(find.text('testName'), findsOneWidget);
      expect(service.lastTheme, 'light');
      expect(tester.takeException(), isNull);

      await auth.updateTheme('dark');
      await tester.pumpAndSettle();
      expect(find.byType(OrbitalBackground), findsNothing);
      expect(find.text('testName'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('orbital preferences fit a small landscape tablet', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 450);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final service = FakeAuthService()
      ..onLogin = () async => testProfile.copyWith(theme: 'light');
    final auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    await auth.login(identifier: 'testName', password: 'password');
    const boundaryKey = ValueKey('theme-preview');
    await tester.pumpWidget(
      RepaintBoundary(
        key: boundaryKey,
        child: InvasionApp(authState: auth),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('settings-button')));
    await tester.pumpAndSettle();
    expect(find.text('Aurore orbitale — clair'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

double _contrast(Color a, Color b) {
  final first = a.computeLuminance();
  final second = b.computeLuminance();
  return (math.max(first, second) + 0.05) / (math.min(first, second) + 0.05);
}
