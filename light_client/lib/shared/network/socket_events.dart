/// Socket.IO event names shared with `common/enums/socket-events`.
abstract final class SocketEvents {
  // Waiting room
  static const createGame = 'createGame';
  static const newGameCreated = 'newGameCreated';
  static const joinRoom = 'joinRoom';
  static const checkGameEntry = 'checkGameEntry';
  static const gameEntryChecked = 'gameEntryChecked';
  static const joinGame = 'joinGame';
  static const joinedGame = 'joinedGame';
  static const joinBot = 'joinBot';
  static const organizerQuit = 'organizerQuit';
  static const getPlayers = 'getPlayers';
  static const playersUpdated = 'playersUpdated';
  static const playerQuit = 'playerQuit';
  static const kickPlayer = 'kickPlayer';
  static const kickedPlayer = 'kickedPlayer';
  static const startGame = 'startGame';
  static const gameStarted = 'gameStarted';
  static const organizerLeft = 'organizerLeft';
  static const setDropInDropOut = 'setDropInDropOut';
  static const dropInDropOutUpdated = 'dropInDropOutUpdated';
  static const gameInaccessible = 'gameInaccessible';
  static const gameAccessible = 'gameAccessible';
  static const mapDeleted = 'mapDeleted';
  static const mapsUpdated = 'mapsUpdated';
  static const error = 'error';
  static const getUnlockedGames = 'getUnlockedGames';
  static const gamesChanged = 'gamesChanged';
  static const unlockedGamesList = 'UnlockedGamesList';
  static const unlockedGamesUpdated = 'UnlockedGamesUpdated';
  static const getAvailableAvatars = 'getAvailableAvatars';
  static const availableAvatarsList = 'AvailableAvatarsList';
  static const availableAvatarsUpdated = 'AvailableAvatarsUpdated';

  // Game lifecycle
  static const abandonGame = 'abandonGame';
  static const gameTerminated = 'gameTerminated';
  static const gameInitialization = 'gameInitialization';
  static const dropIn = 'dropIn';
  static const dropInAccepted = 'dropInAccepted';
  static const dropInNeedsCharacter = 'dropInNeedsCharacter';
  static const playersSorted = 'playersSorted';
  static const debugMode = 'debugMode';
  static const boardUpdated = 'BoardUpdated';
  static const flagDropped = 'flagDropped';
  static const gameOverCtf = 'gameOverCTF';

  // Turns
  static const startTurn = 'startTurn';
  static const endTurn = 'endTurn';
  static const nextTurnCountdown = 'nextTurnCountdown';
  static const timerTick = 'timerTick';
  static const timerEnd = 'timerEnd';
  static const virtualPlayerTurnStarted = 'virtualPlayerTurnStarted';
  static const virtualPlayerTurnEnded = 'virtualPlayerTurnEnded';

  // Movement
  static const moveIntent = 'moveIntent';
  static const getMovementState = 'getMovementState';
  static const movementState = 'movementState';
  static const movementRejected = 'movementRejected';
  static const playerMoved = 'playerMoved';
  static const currentPlayerMoved = 'currPlayerMoved';
  static const takeFlag = 'takeFlag';

  // Actions
  static const interactionIntent = 'interactionIntent';
  static const interactionRejected = 'interactionRejected';
  static const interactionResolved = 'interactionResolved';
  static const getInteractionState = 'getInteractionState';
  static const interactionState = 'interactionState';
  static const toggleDoor = 'toggleDoor';
  static const doorToggled = 'doorToggled';
  static const requestFlagTransfer = 'requestFlagTransfer';
  static const requestedFlagTransfer = 'requestedFlagTransfer';
  static const acceptFlagTransfer = 'acceptFlagTransfer';
  static const refuseFlagTransfer = 'refuseFlagTransfer';
  static const respondFlagTransfer = 'respondFlagTransfer';
  static const boardSpaceship = 'boardSpaceship';
  static const boardedSpaceship = 'boardedSpaceship';
  static const unboardSpaceship = 'unboardSpaceShip';
  static const unboardedSpaceship = 'unboardedSpaceShip';
  static const invalidFlagTransfer = 'invalidFlagTransfer';

  // Combat
  static const startCombat = 'startCombat';
  static const makeChoice = 'makeChoice';
  static const combatStarted = 'combatStarted';
  static const combatRoundReport = 'combatRoundReport';
  static const combatEnded = 'combatEnded';
  static const newRound = 'newRound';
  static const popupClose = 'popupClose';
  static const gameOver = 'gameOver';
  static const combatTimerTick = 'combatTimerTick';

  // Statistics
  static const sendStats = 'sendStats';

  // Chat
  static const sendMessage = 'sendMessage';
  static const receiveMessage = 'receiveMessage';
  static const getChatHistory = 'getChatHistory';
  static const chatHistoryPage = 'chatHistoryPage';
  static const chatHistoryRejected = 'chatHistoryRejected';
  static const leaveGameChatChannel = 'leaveGameChatChannel';
  static const listUserChatChannels = 'listUserChatChannels';
  static const userChatChannels = 'userChatChannels';
  static const createUserChatChannel = 'createUserChatChannel';
  static const joinUserChatChannel = 'joinUserChatChannel';
  static const leaveUserChatChannel = 'leaveUserChatChannel';
  static const deleteUserChatChannel = 'deleteUserChatChannel';
  static const userChatChannelChanged = 'userChatChannelChanged';
  static const userChatChannelDeleted = 'userChatChannelDeleted';
  static const userChatChannelRejected = 'userChatChannelRejected';
  // {userId}: rename that account's messages to "[supprimé]" (3.3.1.13).
  static const senderDeleted = 'chatSenderDeleted';
  static const profileIdentityChanged = 'chatProfileIdentityChanged';
  static const identityUpdated = 'chatIdentityUpdated';
  // After equipping another username effect: the server repaints this
  // account's messages everywhere.
  static const nameColorChanged = 'chatNameColorChanged';
  // {userId, nameColor}: that account's messages now show this effect.
  static const senderNameColorChanged = 'chatSenderNameColorChanged';
  static const joinGeneralChannel = 'joinGeneralChannel';
  static const generalChannelJoined = 'generalChannelJoined';
  static const generalChannelJoinRejected = 'generalChannelJoinRejected';
  static const friendsChanged = 'friendsChanged';
  // {balance, reward?}: the account's new balance, and what a game just paid it.
  static const walletUpdated = 'walletUpdated';
  // No payload: refetch the playable maps (3.6.2.26).
  static const mapsChanged = 'maps.changed';
}
