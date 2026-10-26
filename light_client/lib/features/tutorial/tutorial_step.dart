import 'dart:ui';

import '../../l10n/generated/app_localizations.dart';

/// The light client tutorial's cards, in the order they are shown
/// (SRS 3.10.1). Progress is saved on the account by [id], never by index, so
/// adding or reordering steps never resumes a player on the wrong card.
enum TutorialStep {
  welcome('welcome'),
  home('home'),
  account('account'),
  friends('friends'),
  chat('chat'),
  shop('shop'),
  modeClassic('mode-classic'),
  modeCtf('mode-ctf'),
  createMap('create-map'),
  createCharacter('create-character'),
  waitingRoom('waiting-room'),
  playMove('play-move'),
  playActions('play-actions'),
  playTurn('play-turn'),
  done('done');

  const TutorialStep(this.id);

  final String id;

  /// Raw screenshot of the screen this card talks about (SRS 3.10.1.11), in
  /// the player's language so its labels match the line. [highlightsFor] gives
  /// the outlines that fit it.
  String imageFor(String languageCode) =>
      'assets/tutorial/${languageCode == 'fr' ? 'fr' : 'en'}/$id.png';

  /// Everything the card's line names, as fractions (0-1) of the screenshot:
  /// if the guide says it, the screenshot shows where it is. Drawn as outlines
  /// over the screenshot rather than painted into it, so a screen can be
  /// retaken without re-editing the file. Measured on the tablet captures
  /// (status and gesture bars cropped out).
  List<Rect> highlightsFor(String languageCode) =>
      (languageCode == 'fr' ? _frenchHighlights : null) ?? _englishHighlights;

  List<Rect> get _englishHighlights => switch (this) {
    welcome => const [],
    home => const [
      Rect.fromLTWH(0.320, 0.692, 0.359, 0.128), // the game buttons
      Rect.fromLTWH(0.011, 0.011, 0.047, 0.082), // friends
      Rect.fromLTWH(0.067, 0.011, 0.047, 0.082), // the Boutique
      Rect.fromLTWH(0.833, 0.027, 0.095, 0.049), // the account
    ],
    account => const [
      Rect.fromLTWH(0.296, 0.096, 0.133, 0.054), // statistics
      Rect.fromLTWH(0.571, 0.096, 0.132, 0.054), // preferences
      Rect.fromLTWH(0.177, 0.257, 0.647, 0.086), // name
      Rect.fromLTWH(0.177, 0.857, 0.647, 0.082), // look
    ],
    friends => const [
      Rect.fromLTWH(0.386, 0.136, 0.228, 0.071), // requests
      Rect.fromLTWH(0.619, 0.136, 0.228, 0.071), // search
      Rect.fromLTWH(0.153, 0.288, 0.694, 0.125), // who is online
    ],
    chat => const [
      Rect.fromLTWH(0.661, 0.485, 0.041, 0.073), // the chat button
      Rect.fromLTWH(0.705, 0.171, 0.295, 0.057), // General
    ],
    shop => const [
      Rect.fromLTWH(0.159, 0.215, 0.683, 0.068), // what coins buy
      Rect.fromLTWH(0.172, 0.474, 0.138, 0.077), // a price
    ],
    modeClassic => const [
      Rect.fromLTWH(0.303, 0.569, 0.393, 0.076), // the stance choice
      Rect.fromLTWH(0.752, 0.106, 0.237, 0.201), // combats won
    ],
    modeCtf => const [
      Rect.fromLTWH(0.537, 0.766, 0.050, 0.087), // the flag
      Rect.fromLTWH(0.752, 0.106, 0.237, 0.408), // the two teams
      Rect.fromLTWH(0.330, 0.247, 0.033, 0.057), // your starting square
    ],
    createMap => const [
      Rect.fromLTWH(0.547, 0.524, 0.027, 0.030), // the mode
      Rect.fromLTWH(0.662, 0.115, 0.068, 0.041), // the badge
    ],
    createCharacter => const [
      Rect.fromLTWH(0.011, 0.101, 0.290, 0.732), // the avatar
      Rect.fromLTWH(0.330, 0.367, 0.317, 0.143), // the +2 bonus
      Rect.fromLTWH(0.659, 0.367, 0.317, 0.143), // the combat die
    ],
    waitingRoom => const [
      Rect.fromLTWH(0.370, 0.891, 0.196, 0.068), // add virtual players
      Rect.fromLTWH(0.670, 0.137, 0.034, 0.060), // remove someone
      Rect.fromLTWH(0.294, 0.825, 0.155, 0.035), // Drop-in / Drop-out
      Rect.fromLTWH(0.164, 0.891, 0.195, 0.068), // start
    ],
    playMove => const [
      Rect.fromLTWH(0.463, 0.539, 0.119, 0.103), // what a tile does
      Rect.fromLTWH(0.362, 0.302, 0.046, 0.082), // ice
      Rect.fromLTWH(0.408, 0.302, 0.046, 0.082), // asteroids
    ],
    playActions => const [
      Rect.fromLTWH(0.052, 0.702, 0.155, 0.058), // the action button
      Rect.fromLTWH(0.407, 0.383, 0.047, 0.082), // a door
    ],
    playTurn => const [
      Rect.fromLTWH(0.047, 0.143, 0.166, 0.083), // the timer
      Rect.fromLTWH(0.047, 0.284, 0.166, 0.058), // End turn
      Rect.fromLTWH(0.016, 0.022, 0.139, 0.057), // Abandon game
    ],
    done => const [
      Rect.fromLTWH(0.573, 0.096, 0.130, 0.056), // Preferences
      Rect.fromLTWH(0.459, 0.871, 0.083, 0.072), // Restart
    ],
  };

  // Measured on the French screenshots where a label runs longer (or the
  // player spawned elsewhere); null: the English outlines fit.
  List<Rect>? get _frenchHighlights => switch (this) {
    modeCtf => const [
      Rect.fromLTWH(0.537, 0.766, 0.050, 0.087), // the flag
      Rect.fromLTWH(0.752, 0.106, 0.237, 0.408), // the two teams
      Rect.fromLTWH(0.515, 0.247, 0.031, 0.057), // your starting square
    ],
    playMove => const [
      Rect.fromLTWH(0.463, 0.539, 0.121, 0.128), // what a tile does
      Rect.fromLTWH(0.362, 0.302, 0.046, 0.082), // ice
      Rect.fromLTWH(0.408, 0.302, 0.046, 0.082), // asteroids
    ],
    playActions => const [
      Rect.fromLTWH(0.044, 0.702, 0.171, 0.058), // the action button
      Rect.fromLTWH(0.407, 0.383, 0.047, 0.082), // a door
    ],
    playTurn => const [
      Rect.fromLTWH(0.047, 0.143, 0.166, 0.083), // the timer
      Rect.fromLTWH(0.047, 0.284, 0.166, 0.058), // End turn
      Rect.fromLTWH(0.016, 0.022, 0.186, 0.057), // Abandon game
    ],
    done => const [
      Rect.fromLTWH(0.573, 0.096, 0.130, 0.056), // Preferences
      Rect.fromLTWH(0.439, 0.871, 0.122, 0.072), // Recommencer
    ],
    _ => null,
  };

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
      TutorialStep.modeClassic => l10n.tutorialModeClassicTitle,
      TutorialStep.modeCtf => l10n.tutorialModeCtfTitle,
      TutorialStep.createMap => l10n.tutorialCreateMapTitle,
      TutorialStep.createCharacter => l10n.tutorialCreateCharacterTitle,
      TutorialStep.waitingRoom => l10n.tutorialWaitingRoomTitle,
      TutorialStep.playMove => l10n.tutorialPlayMoveTitle,
      TutorialStep.playActions => l10n.tutorialPlayActionsTitle,
      TutorialStep.playTurn => l10n.tutorialPlayTurnTitle,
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
      TutorialStep.modeClassic => l10n.tutorialModeClassicBody,
      TutorialStep.modeCtf => l10n.tutorialModeCtfBody,
      TutorialStep.createMap => l10n.tutorialCreateMapBody,
      TutorialStep.createCharacter => l10n.tutorialCreateCharacterBody,
      TutorialStep.waitingRoom => l10n.tutorialWaitingRoomBody,
      TutorialStep.playMove => l10n.tutorialPlayMoveBody,
      TutorialStep.playActions => l10n.tutorialPlayActionsBody,
      TutorialStep.playTurn => l10n.tutorialPlayTurnBody,
      TutorialStep.done => l10n.tutorialDoneBody,
    };
