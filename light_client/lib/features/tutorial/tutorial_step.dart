import '../../l10n/generated/app_localizations.dart';

/// The real screens the tutorial walks the player through. [home] is the
/// app's first route; every other one is pushed over it.
enum TutorialScreen { home, account, friends, boutique, creation }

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
  boutiqueTabs,
  creationMapCard,
  tutorialRestart,
}

/// The light client tutorial's steps, in the order they are shown
/// (SRS 3.10.1). It tours the app's menus, not a game: how to play is left
/// to the game itself. Progress is saved on the account by [id], never by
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
  shop('shop', TutorialScreen.boutique, TutorialSpot.boutiqueTabs),
  createMap(
    'create-map',
    TutorialScreen.creation,
    TutorialSpot.creationMapCard,
  ),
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
      TutorialStep.shop => l10n.tutorialShopTitle,
      TutorialStep.createMap => l10n.tutorialCreateMapTitle,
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
      TutorialStep.shop => l10n.tutorialShopBody,
      TutorialStep.createMap => l10n.tutorialCreateMapBody,
      TutorialStep.done => l10n.tutorialDoneBody,
    };
