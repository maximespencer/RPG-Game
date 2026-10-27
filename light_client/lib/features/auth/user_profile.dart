/// Account profile matching `common/interfaces/user-profile.interface.ts`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
    this.theme = 'dark',
    this.language = 'fr',
    this.customAvatarPath,
    this.customAvatarUrl,
    this.nameColor,
    this.email,
  });

  final String id;
  final String username;
  final String avatar;
  final bool isOnline;

  /// Not a `profiles` column - lives only in Supabase's own auth user.
  final String? email;

  /// One of the predefined theme options ('dark', 'light'). Stored on the
  /// account (`profiles.theme`) so it follows the user across clients.
  final String theme;

  /// One of the predefined language options ('fr', 'en'). Stored on the
  /// account (`profiles.language`) so it follows the user across clients —
  /// see AppLocale for the device-local choice used before login.
  final String language;

  /// Storage object path for a captured photo (`profiles.custom_avatar_path`).
  /// Kept so a later replacement knows what to remove from Storage; render
  /// [customAvatarUrl] instead.
  final String? customAvatarPath;

  /// Public Storage URL for a captured photo, resolved by the caller (only
  /// `AuthService` has the Supabase client needed to build it). Null means
  /// [avatar] is the one to render.
  final String? customAvatarUrl;

  /// The equipped username color (`profiles.name_color`): a name-color item
  /// id bought in the boutique, null for the default color.
  final String? nameColor;

  /// What to show for this account: the photo when there is one (3.4.2.2),
  /// the predefined avatar otherwise. See `accountAvatarImage`.
  String get displayAvatar => customAvatarUrl ?? avatar;

  UserProfile copyWith({
    String? username,
    String? avatar,
    String? theme,
    String? language,
    String? customAvatarPath,
    String? customAvatarUrl,
    bool clearCustomAvatar = false,
    String? nameColor,
    bool clearNameColor = false,
    String? email,
  }) => UserProfile(
    id: id,
    username: username ?? this.username,
    avatar: avatar ?? this.avatar,
    isOnline: isOnline,
    theme: theme ?? this.theme,
    language: language ?? this.language,
    customAvatarPath: clearCustomAvatar
        ? null
        : (customAvatarPath ?? this.customAvatarPath),
    customAvatarUrl: clearCustomAvatar
        ? null
        : (customAvatarUrl ?? this.customAvatarUrl),
    nameColor: clearNameColor ? null : (nameColor ?? this.nameColor),
    email: email ?? this.email,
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
        customAvatarPath: json['custom_avatar_path'] as String?,
        customAvatarUrl: customAvatarUrl,
        nameColor: json['name_color'] as String?,
      );
    }
    throw const FormatException('Invalid account profile');
  }
}
