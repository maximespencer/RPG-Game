/// Public configuration shared with the heavy client's Supabase project.
/// Override both values with --dart-define when targeting another environment.
abstract final class SupabaseConfig {
  static const url = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://wmlbhbojalovbyswqhmd.supabase.co',
  );

  // This is the public anon key, never the server's service_role key.
  static const anonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'
        'eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndtbGJoYm9qYWxvdmJ5c3dxaG1kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg4NzcwNjMsImV4cCI6MjEwNDQ1MzA2M30.'
        'UsIhvDw1X_VzOWpfiAM3xY3aSVGJGl8GCL5T6tG7aA8',
  );
}
