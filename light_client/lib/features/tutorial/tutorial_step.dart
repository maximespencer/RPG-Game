import '../../l10n/generated/app_localizations.dart';

/// The real screens the tutorial walks the player through. [home] is the
/// app's first route; every other one is pushed over it.
enum TutorialScreen {
  home,
  account,
  friends,
  boutique,
  creation,
  character,
  waitingRoom,
}

/// What a step's line is about, wrapped in the app by a `TutorialTarget` so
/// the guide can light it up on the real screen.
enum TutorialSpot {
  homeGameButtons,
  accountProfile,
  accountStatistics,
  accountSecurity,
  accountPreferences,
  accountManagement,
  friendsTabs,
  chatToggle,
  chatChannels,
  chatCreateChannel,
  chatMyChannels,
  boutiqueTabs,
  creationMapCard,
  characterEditor,
  waitingPlayers,
  waitingControls,
  tutorialRestart,
}

/// The light client tutorial's steps, in the order they are shown
/// (SRS 3.10.1). It tours the app's menus, then the steps up to a game's
/// start (character, waiting room, launch); the game itself is not shown.
/// Progress is saved on the account by [id], never by
/// index, so adding or removing steps never resumes a player on the wrong one.
enum TutorialStep {
  welcome('welcome', TutorialScreen.home, null),
  home('home', TutorialScreen.home, TutorialSpot.homeGameButtons),
  // Keeps the id of the single account step it replaced, so a player saved
  // there resumes on the account's first tab.
  accountProfile(
    'account',
    TutorialScreen.account,
    TutorialSpot.accountProfile,
  ),
  accountStatistics(
    'account-statistics',
    TutorialScreen.account,
    TutorialSpot.accountStatistics,
  ),
  accountSecurity(
    'account-security',
    TutorialScreen.account,
    TutorialSpot.accountSecurity,
  ),
  accountPreferences(
    'account-preferences',
    TutorialScreen.account,
    TutorialSpot.accountPreferences,
  ),
  accountManagement(
    'account-management',
    TutorialScreen.account,
    TutorialSpot.accountManagement,
  ),
  friends('friends', TutorialScreen.friends, TutorialSpot.friendsTabs),
  chat('chat', TutorialScreen.home, TutorialSpot.chatToggle, opensChat: true),
  chatChannels(
    'chat-channels',
    TutorialScreen.home,
    TutorialSpot.chatChannels,
    opensChat: true,
  ),
  chatCreateChannel(
    'chat-create-channel',
    TutorialScreen.home,
    TutorialSpot.chatCreateChannel,
    opensChat: true,
  ),
  chatMyChannels(
    'chat-my-channels',
    TutorialScreen.home,
    TutorialSpot.chatMyChannels,
    opensChat: true,
  ),
  shop('shop', TutorialScreen.boutique, TutorialSpot.boutiqueTabs),
  createMap(
    'create-map',
    TutorialScreen.creation,
    TutorialSpot.creationMapCard,
  ),
  gameModes(
    'game-modes',
    TutorialScreen.creation,
    TutorialSpot.creationMapCard,
  ),
  character(
    'character',
    TutorialScreen.character,
    TutorialSpot.characterEditor,
  ),
  waitingRoom(
    'waiting-room',
    TutorialScreen.waitingRoom,
    TutorialSpot.waitingPlayers,
  ),
  launch('launch', TutorialScreen.waitingRoom, TutorialSpot.waitingControls),
  done('done', TutorialScreen.account, TutorialSpot.tutorialRestart);

  const TutorialStep(this.id, this.screen, this.spot, {this.opensChat = false});

  final String id;

  /// The screen shown under the guide while this step is up.
  final TutorialScreen screen;

  /// The one thing the line is about, scrolled into view and lit up. A single
  /// spot per step, so the player always knows where to look.
  final TutorialSpot? spot;

  /// The chat drawer slides open for this step.
  final bool opensChat;

  /// Null for a missing or unknown id (a step since removed): the caller
  /// resumes at the first step.
  static TutorialStep? fromId(String? id) {
    for (final step in values) {
      if (step.id == id) return step;
    }
    return null;
  }
}

String tutorialStepTitle(AppLocalizations l10n, TutorialStep step) =>
    switch (step) {
      TutorialStep.welcome => l10n.tutorialWelcomeTitle,
      TutorialStep.home => l10n.tutorialHomeTitle,
      TutorialStep.accountProfile => l10n.tutorialAccountProfileTitle,
      TutorialStep.accountStatistics => l10n.tutorialAccountStatisticsTitle,
      TutorialStep.accountSecurity => l10n.tutorialAccountSecurityTitle,
      TutorialStep.accountPreferences => l10n.tutorialAccountPreferencesTitle,
      TutorialStep.accountManagement => l10n.tutorialAccountManagementTitle,
      TutorialStep.friends => l10n.tutorialFriendsTitle,
      TutorialStep.chat => l10n.tutorialChatTitle,
      TutorialStep.chatChannels => l10n.tutorialChatChannelsTitle,
      TutorialStep.chatCreateChannel => l10n.tutorialChatCreateChannelTitle,
      TutorialStep.chatMyChannels => l10n.tutorialChatMyChannelsTitle,
      TutorialStep.shop => l10n.tutorialShopTitle,
      TutorialStep.createMap => l10n.tutorialCreateMapTitle,
      TutorialStep.gameModes => l10n.tutorialGameModesTitle,
      TutorialStep.character => l10n.tutorialCharacterTitle,
      TutorialStep.waitingRoom => l10n.tutorialWaitingRoomTitle,
      TutorialStep.launch => l10n.tutorialLaunchTitle,
      TutorialStep.done => l10n.tutorialDoneTitle,
    };

String tutorialStepBody(AppLocalizations l10n, TutorialStep step) =>
    switch (step) {
      TutorialStep.welcome => l10n.tutorialWelcomeBody,
      TutorialStep.home => l10n.tutorialHomeBody,
      TutorialStep.accountProfile => l10n.tutorialAccountProfileBody,
      TutorialStep.accountStatistics => l10n.tutorialAccountStatisticsBody,
      TutorialStep.accountSecurity => l10n.tutorialAccountSecurityBody,
      TutorialStep.accountPreferences => l10n.tutorialAccountPreferencesBody,
      TutorialStep.accountManagement => l10n.tutorialAccountManagementBody,
      TutorialStep.friends => l10n.tutorialFriendsBody,
      TutorialStep.chat => l10n.tutorialChatBody,
      TutorialStep.chatChannels => l10n.tutorialChatChannelsBody,
      TutorialStep.chatCreateChannel => l10n.tutorialChatCreateChannelBody,
      TutorialStep.chatMyChannels => l10n.tutorialChatMyChannelsBody,
      TutorialStep.shop => l10n.tutorialShopBody,
      TutorialStep.createMap => l10n.tutorialCreateMapBody,
      TutorialStep.gameModes => l10n.tutorialGameModesBody,
      TutorialStep.character => l10n.tutorialCharacterBody,
      TutorialStep.waitingRoom => l10n.tutorialWaitingRoomBody,
      TutorialStep.launch => l10n.tutorialLaunchBody,
      TutorialStep.done => l10n.tutorialDoneBody,
    };
