import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  testWidgets('auth layouts and avatar dialog render without overflow', (
    tester,
  ) async {
    final service = FakeAuthService();
    final auth = AuthState(service: service);
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    await tester.binding.setSurfaceSize(const Size(1440, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    const monoPath = String.fromEnvironment('AUTH_PREVIEW_MONO_FONT');
    const sansPath = String.fromEnvironment('AUTH_PREVIEW_SANS_FONT');
    for (final (family, path) in [
      ('monospace', monoPath),
      ('Roboto', sansPath),
    ]) {
      if (path.isNotEmpty) {
        await tester.runAsync(() async {
          final bytes = await File(path).readAsBytes();
          final loader = FontLoader(family)
            ..addFont(Future.value(ByteData.sublistView(bytes)));
          await loader.load();
        });
      }
    }
    final icons = FontLoader('MaterialIcons')
      ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
    await icons.load();
    const boundaryKey = ValueKey('auth-preview');
    await tester.pumpWidget(
      RepaintBoundary(
        key: boundaryKey,
        child: InvasionApp(authState: auth),
      ),
    );
    await tester.pump(const Duration(milliseconds: 600));

    Future<void> capture(String name) async {
      expect(tester.takeException(), isNull);
      const directory = String.fromEnvironment('AUTH_PREVIEW_DIR');
      if (directory.isEmpty) return;
      // Give native image decoding time to finish before exporting pixels.
      for (var frame = 0; frame < 3; frame++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 100)),
        );
        await tester.pump(const Duration(milliseconds: 100));
      }
      final boundary = tester.renderObject<RenderRepaintBoundary>(
        find.byKey(boundaryKey),
      );
      await tester.runAsync(() async {
        final image = await boundary.toImage();
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        await Directory(directory).create(recursive: true);
        await File('$directory/$name.png')
            .writeAsBytes(bytes!.buffer.asUint8List());
        image.dispose();
      });
    }

    Future<void> tap(String key) async {
      await tester.ensureVisible(find.byKey(ValueKey(key)));
      await tester.pump();
      await tester.tap(find.byKey(ValueKey(key)));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));
      await tester.pump();
    }

    await capture('welcome');
    await tap('welcome-login-button');
    await capture('login');
    await tap('login-signup-link');
    await capture('signup');
    await tap('signup-avatar-picker');
    expect(find.byKey(const ValueKey('signup-avatar-12')), findsOneWidget);
    // The boutique's exclusive profile avatars (13 to 16) are not offered to a new account.
    expect(find.byKey(const ValueKey('signup-avatar-16')), findsNothing);
    await capture('avatars');
    await tap('signup-avatar-3');
    expect(find.text('Changer d’avatar'), findsOneWidget);
    await tap('signup-avatar-picker');
    await tap('avatar-picker-close');
    expect(find.text('Changer d’avatar'), findsOneWidget);
    expect(auth.user, isNull);
    expect(service.registerCalls, 0);
  });
}
