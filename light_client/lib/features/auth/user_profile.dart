/// Account profile matching `common/interfaces/user-profile.interface.ts`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
    this.theme = 'dark',
    this.language = 'fr',
    this.customAvatarUrl,
  });

  final String id;
  final String username;
  final String avatar;
  final bool isOnline;

  /// One of the predefined theme options ('dark', 'light'). Stored on the
  /// account (`profiles.theme`) so it follows the user across clients.
  final String theme;

  /// One of the predefined language options ('fr', 'en'). Stored on the
  /// account (`profiles.language`) so it follows the user across clients —
  /// see AppLocale for the device-local choice used before login.
  final String language;

  /// Public Storage URL for a captured photo, resolved by the caller (only
  /// `AuthService` has the Supabase client needed to build it). Null means
  /// [avatar] is the one to render.
  final String? customAvatarUrl;

  UserProfile copyWith({String? theme, String? language}) => UserProfile(
    id: id,
    username: username,
    avatar: avatar,
    isOnline: isOnline,
    theme: theme ?? this.theme,
    language: language ?? this.language,
    customAvatarUrl: customAvatarUrl,
  );

  factory UserProfile.fromJson(
    Map<String, dynamic> json, {
    String? customAvatarUrl,
  }) {
    if (json case {
      'id': final String id,
      'username': final String username,
      'avatar': final String avatar,
      'is_online': final bool isOnline,
    }) {
      return UserProfile(
        id: id,
        username: username,
        avatar: avatar,
        isOnline: isOnline,
        // Older rows predating the theme/language columns (or a select that
        // omits them in a test double) default to the same values the DB
        // columns do.
        theme: json['theme'] as String? ?? 'dark',
        language: json['language'] as String? ?? 'fr',
        customAvatarUrl: customAvatarUrl,
      );
    }
    throw const FormatException('Invalid account profile');
  }
}
