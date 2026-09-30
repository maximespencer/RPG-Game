import 'package:flutter_application_1/features/auth/user_profile.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('reads the account profile without changing the server avatar path', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Victor',
      'avatar': 'assets/images/avatar1.webp',
      'is_online': false,
    });

    expect(profile.id, 'account-id');
    expect(profile.username, 'Victor');
    expect(profile.avatar, 'assets/images/avatar1.webp');
    expect(profile.isOnline, isFalse);
    expect(profile.customAvatarUrl, isNull);
  });

  test('carries a resolved custom avatar URL when the caller supplies one', () {
    final profile = UserProfile.fromJson(
      {
        'id': 'account-id',
        'username': 'Victor',
        'avatar': 'assets/images/avatar1.webp',
        'is_online': false,
        'custom_avatar_path': 'account-id/avatar.jpg',
      },
      customAvatarUrl: 'https://example.test/avatars/account-id/avatar.jpg',
    );

    expect(
      profile.customAvatarUrl,
      'https://example.test/avatars/account-id/avatar.jpg',
    );
  });

  test('rejects incomplete or incorrectly typed profiles', () {
    expect(
      () => UserProfile.fromJson({'id': 'account-id'}),
      throwsFormatException,
    );
    expect(
      () => UserProfile.fromJson({
        'id': 'account-id',
        'username': 'Victor',
        'avatar': 'assets/images/avatar1.webp',
        'is_online': 'true',
      }),
      throwsFormatException,
    );
  });
}
