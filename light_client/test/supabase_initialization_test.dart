import 'package:flutter/services.dart';
import 'package:flutter_application_1/main.dart' as app;
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  testWidgets('starts the app with Supabase and no authenticated session', (
    tester,
  ) async {
    // The SDK initializes its PKCE storage even without session persistence.
    const preferencesChannel = MethodChannel(
      'plugins.flutter.io/shared_preferences',
    );
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      preferencesChannel,
      (call) async => call.method == 'getAll' ? <String, Object>{} : null,
    );
    addTearDown(() async {
      await Supabase.instance.dispose();
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        preferencesChannel,
        null,
      );
    });

    await tester.runAsync(app.main);
    await tester.pump();

    expect(Supabase.instance.isInitialized, isTrue);
    expect(Supabase.instance.client.auth.currentSession, isNull);
    expect(find.text('INVASION'), findsOneWidget);
    expect(find.text('SE CONNECTER'), findsOneWidget);
    expect(find.text('CRÉER UN COMPTE'), findsOneWidget);
    expect(find.text('Créer une partie'), findsNothing);
    expect(find.text('Joindre une partie'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
