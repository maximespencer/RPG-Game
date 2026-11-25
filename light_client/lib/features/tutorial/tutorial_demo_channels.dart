import '../../l10n/generated/app_localizations.dart';
import '../chat/user_chat_channels.dart';
import 'tutorial_step.dart';

/// Example channels shown in the chat during the channel steps, so a player
/// without any still sees what the guide talks about: the channel to join, then
/// the one they would have joined and created. Null on every other step.
List<UserChatChannel>? tutorialDemoChannels(
  AppLocalizations l10n,
  TutorialStep? step,
) {
  UserChatChannel channel(
    String id,
    String name, {
    bool isMember = false,
    bool isOwner = false,
  }) => UserChatChannel(
    id: 'tutorial-$id',
    name: name,
    isMember: isMember,
    isOwner: isOwner,
  );
  final recruits = l10n.tutorialDemoChannelRecruits;
  final tactics = l10n.tutorialDemoChannelTactics;
  final own = l10n.tutorialDemoChannelOwn;

  return switch (step) {
    TutorialStep.chatChannels => [
      channel('tactics', tactics),
      channel('recruits', recruits),
    ],
    TutorialStep.chatCreateChannel => [
      channel('tactics', tactics, isMember: true),
      channel('recruits', recruits),
    ],
    TutorialStep.chatMyChannels => [
      channel('tactics', tactics, isMember: true),
      channel('own', own, isMember: true, isOwner: true),
      channel('recruits', recruits),
    ],
    _ => null,
  };
}
