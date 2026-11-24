import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/app.dart';
import 'shared/background/session_keep_alive.dart';
import 'shared/config/supabase_config.dart';
import 'shared/locale/app_locale.dart';

export 'app/app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations(const [
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  // Fullscreen: the status and navigation bars take height the game (and its
  // chat) needs. A swipe from the edge shows them for a moment.
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  await Supabase.initialize(
    url: SupabaseConfig.url,
    publishableKey: SupabaseConfig.anonKey,
    authOptions: const FlutterAuthClientOptions(
      persistSession: false,
      detectSessionInUri: false,
    ),
  );
  final appLocale = AppLocale();
  await appLocale.load();
  runApp(
    InvasionApp(
      appLocale: appLocale,
      keepAlive: !kIsWeb && defaultTargetPlatform == TargetPlatform.android
          ? AndroidSessionKeepAlive()
          : const NoSessionKeepAlive(),
    ),
  );
}
