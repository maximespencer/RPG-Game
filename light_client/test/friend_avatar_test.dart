import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/friends/friend_avatar.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_test/flutter_test.dart';

// Regression: predefined profile avatars (assets/profile-avatars/profileN.webp)
// were never recognized, since the resolver only matched the game-character
// avatar naming (assets/images/avatarN.webp) - every friend fell back silently
// to the placeholder icon.
void main() {
  Future<void> pump(WidgetTester tester, FriendProfile profile) =>
      tester.pumpWidget(
        MaterialApp(
          locale: const Locale('fr'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: Scaffold(body: FriendAvatar(profile: profile)),
        ),
      );

  testWidgets('shows the friend\'s predefined profile avatar', (
    tester,
  ) async {
    const profile = FriendProfile(
      id: 'bob-id',
      username: 'Bob',
      avatar: 'assets/profile-avatars/profile7.webp',
      isOnline: true,
    );
    await pump(tester, profile);

    expect(
      tester.widget<Image>(find.byType(Image)).image,
      const AssetImage('assets/profile-avatars/profile7.webp'),
    );
  });

  testWidgets('falls back to a placeholder icon for an unrecognized avatar', (
    tester,
  ) async {
    const profile = FriendProfile(
      id: 'bob-id',
      username: 'Bob',
      avatar: 'not-a-real-avatar-path',
      isOnline: true,
    );
    await pump(tester, profile);

    expect(find.byType(Image), findsNothing);
    expect(find.byIcon(Icons.person), findsOneWidget);
  });
}
