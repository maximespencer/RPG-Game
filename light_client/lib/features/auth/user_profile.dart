/// Account profile matching `common/interfaces/user-profile.interface.ts`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
    this.theme = 'dark',
    this.customAvatarUrl,
  });

  final String id;
  final String username;
  final String avatar;
  final bool isOnline;

  /// One of the predefined theme options ('dark', 'light'). Stored on the
  /// account (`profiles.theme`) so it follows the user across clients.
  final String theme;

  /// Public Storage URL for a captured photo, resolved by the caller (only
  /// `AuthService` has the Supabase client needed to build it). Null means
  /// [avatar] is the one to render.
  final String? customAvatarUrl;

  UserProfile copyWith({String? theme}) => UserProfile(
    id: id,
    username: username,
    avatar: avatar,
    isOnline: isOnline,
    theme: theme ?? this.theme,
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
        // Older rows predating the theme column (or a select that omits it
        // in a test double) default to the same 'dark' the DB column does.
        theme: json['theme'] as String? ?? 'dark',
        customAvatarUrl: customAvatarUrl,
      );
    }
    throw const FormatException('Invalid account profile');
  }
}
