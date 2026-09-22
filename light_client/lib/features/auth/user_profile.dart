/// Account profile matching `common/interfaces/user-profile.interface.ts`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
  });

  final String id;
  final String username;
  final String avatar;
  final bool isOnline;

  factory UserProfile.fromJson(Map<String, dynamic> json) {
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
      );
    }
    throw const FormatException('Invalid account profile');
  }
}
