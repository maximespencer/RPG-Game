/// Account profile matching `common/interfaces/user-profile.interface.ts`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
    this.customAvatarUrl,
  });

  final String id;
  final String username;
  final String avatar;
  final bool isOnline;

  /// Public Storage URL for a captured photo, resolved by the caller (only
  /// `AuthService` has the Supabase client needed to build it). Null means
  /// [avatar] is the one to render.
  final String? customAvatarUrl;

  factory UserProfile.fromJson(Map<String, dynamic> json, {String? customAvatarUrl}) {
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
        customAvatarUrl: customAvatarUrl,
      );
    }
    throw const FormatException('Invalid account profile');
  }
}
