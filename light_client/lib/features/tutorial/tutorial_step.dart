import '../../l10n/generated/app_localizations.dart';

/// The real screens the tutorial walks the player through. [home] is the
/// app's first route; every other one is pushed over it.
enum TutorialScreen { home, account, friends, boutique, creation, preferences }

/// What a step's line names, wrapped in the app by a `TutorialTarget` so the
/// guide can light it up on the real screen.
enum TutorialSpot {
  homeGameButtons,
  homeFriends,
  homeBoutique,
  homeAccount,
  accountUsername,
  accountAvatar,
  accountStatisticsTab,
  accountPreferencesTab,
  friendsList,
  friendsRequestsTab,
  friendsSearchTab,
  chatToggle,
  chatGeneral,
  boutiqueTabs,
  boutiquePrice,
  creationMapMode,
  creationMapBadge,
  tutorialRestart,
}

/// The light client tutorial's steps, in the order they are shown
/// (SRS 3.10.1). It tours the app's menus, not a game: how to play is left
/// to the game itself. Progress is saved on the account by [id], never by
/// index, so adding or removing steps never resumes a player on the wrong one.
enum TutorialStep {
  welcome('welcome', TutorialScreen.home, []),
  home('home', TutorialScreen.home, [
    TutorialSpot.homeGameButtons,
    TutorialSpot.homeFriends,
    TutorialSpot.homeBoutique,
    TutorialSpot.homeAccount,
  ]),
  account('account', TutorialScreen.account, [
    TutorialSpot.accountUsername,
    TutorialSpot.accountAvatar,
    TutorialSpot.accountStatisticsTab,
    TutorialSpot.accountPreferencesTab,
  ]),
  friends('friends', TutorialScreen.friends, [
    TutorialSpot.friendsList,
    TutorialSpot.friendsRequestsTab,
    TutorialSpot.friendsSearchTab,
  ]),
  chat('chat', TutorialScreen.home, [
    TutorialSpot.chatToggle,
    TutorialSpot.chatGeneral,
  ], opensChat: true),
  shop('shop', TutorialScreen.boutique, [
    TutorialSpot.boutiqueTabs,
    TutorialSpot.boutiquePrice,
  ]),
  createMap('create-map', TutorialScreen.creation, [
    TutorialSpot.creationMapMode,
    TutorialSpot.creationMapBadge,
  ]),
  done('done', TutorialScreen.preferences, [
    TutorialSpot.tutorialRestart,
    TutorialSpot.accountPreferencesTab,
  ]);

  const TutorialStep(
    this.id,
    this.screen,
    this.spots, {
    this.opensChat = false,
  });

  final String id;

  /// The screen shown under the guide while this step is up.
  final TutorialScreen screen;

  /// Everything the line names: if the guide says it, the screen shows where
  /// it is. The first one is scrolled into view.
  final List<TutorialSpot> spots;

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
      TutorialStep.account => l10n.tutorialAccountTitle,
      TutorialStep.friends => l10n.tutorialFriendsTitle,
      TutorialStep.chat => l10n.tutorialChatTitle,
      TutorialStep.shop => l10n.tutorialShopTitle,
      TutorialStep.createMap => l10n.tutorialCreateMapTitle,
      TutorialStep.done => l10n.tutorialDoneTitle,
    };

String tutorialStepBody(AppLocalizations l10n, TutorialStep step) =>
    switch (step) {
      TutorialStep.welcome => l10n.tutorialWelcomeBody,
      TutorialStep.home => l10n.tutorialHomeBody,
      TutorialStep.account => l10n.tutorialAccountBody,
      TutorialStep.friends => l10n.tutorialFriendsBody,
      TutorialStep.chat => l10n.tutorialChatBody,
      TutorialStep.shop => l10n.tutorialShopBody,
      TutorialStep.createMap => l10n.tutorialCreateMapBody,
      TutorialStep.done => l10n.tutorialDoneBody,
    };
