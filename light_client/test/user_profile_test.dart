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
    // A row predating the theme column (or a select that omits it) defaults
    // to the same value the DB column does.
    expect(profile.theme, 'dark');
  });

  test('reads an explicit theme and lets copyWith change it', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Victor',
      'avatar': 'assets/images/avatar1.webp',
      'is_online': false,
      'theme': 'light',
    });

    expect(profile.theme, 'light');
    final reverted = profile.copyWith(theme: 'dark');
    expect(reverted.theme, 'dark');
    expect(reverted.id, profile.id);
  });

  test('carries a resolved custom avatar URL when the caller supplies one', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Victor',
      'avatar': 'assets/images/avatar1.webp',
      'is_online': false,
      'custom_avatar_path': 'account-id/avatar.jpg',
    }, customAvatarUrl: 'https://example.test/avatars/account-id/avatar.jpg');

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

  test('a row without tutorial columns has never started the tutorial', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Victor',
      'avatar': 'assets/images/avatar1.webp',
      'is_online': false,
    });

    expect(profile.tutorialStep, isNull);
    expect(profile.tutorialCompleted, isFalse);
    expect(profile.hasStartedTutorial, isFalse);
  });

  test('reads tutorial progress and lets copyWith change it', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Victor',
      'avatar': 'assets/images/avatar1.webp',
      'is_online': false,
      'tutorial_step': 'shop',
      'tutorial_completed': false,
    });

    expect(profile.tutorialStep, 'shop');
    expect(profile.hasStartedTutorial, isTrue);
    final done = profile.copyWith(
      tutorialStep: 'done',
      tutorialCompleted: true,
    );
    expect(done.tutorialStep, 'done');
    expect(done.tutorialCompleted, isTrue);
    expect(done.username, 'Victor');
  });

  test('reads the equipped username color, and lets copyWith clear it', () {
    final profile = UserProfile.fromJson({
      'id': 'account-id',
      'username': 'Player',
      'avatar': 'assets/profile-avatars/profile1.webp',
      'is_online': true,
      'name_color': 'name-color-gold',
    });

    expect(profile.nameColor, 'name-color-gold');
    expect(profile.copyWith(username: 'Other').nameColor, 'name-color-gold');
    expect(profile.copyWith(clearNameColor: true).nameColor, isNull);
  });
}
