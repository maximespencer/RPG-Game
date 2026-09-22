import 'package:flutter_application_1/shared/config/supabase_config.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  test(
    'reads username availability from the configured Supabase project',
    () async {
      final client = SupabaseClient(
        SupabaseConfig.url,
        SupabaseConfig.anonKey,
        authOptions: const AuthClientOptions(autoRefreshToken: false),
      );
      addTearDown(client.dispose);

      final available = await client
          .rpc(
            'check_username_available',
            params: {'p_username': 'supabase_probe'},
          )
          .timeout(const Duration(seconds: 10));

      // Either result is valid: this test never creates or reserves a username.
      expect(available, isA<bool>());
      expect(client.auth.currentSession, isNull);
    },
    skip: !const bool.fromEnvironment('RUN_SUPABASE_SMOKE_TEST'),
  );
}
