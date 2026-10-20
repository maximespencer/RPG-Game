/// Socket.IO event names shared with `common/enums/socket-events`.
abstract final class SocketEvents {
  static const createGame = 'createGame';
  static const newGameCreated = 'newGameCreated';
  static const joinRoom = 'joinRoom';
  static const joinGame = 'joinGame';
  static const joinBot = 'joinBot';
  static const getPlayers = 'getPlayers';
  static const playersUpdated = 'playersUpdated';
  static const playerQuit = 'playerQuit';
  static const kickPlayer = 'kickPlayer';
  static const kickedPlayer = 'kickedPlayer';
  static const organizerLeft = 'organizerLeft';
  static const gameInaccessible = 'gameInaccessible';
  static const gameAccessible = 'gameAccessible';
  static const mapDeleted = 'mapDeleted';
  static const error = 'error';
  static const getUnlockedGames = 'getUnlockedGames';
  static const unlockedGamesList = 'UnlockedGamesList';
  static const unlockedGamesUpdated = 'UnlockedGamesUpdated';
  static const getAvailableAvatars = 'getAvailableAvatars';
  static const availableAvatarsList = 'AvailableAvatarsList';
  static const availableAvatarsUpdated = 'AvailableAvatarsUpdated';
  static const sendMessage = 'sendMessage';
  static const receiveMessage = 'receiveMessage';
  // {userId}: rename that account's messages to "[supprimé]" (3.3.1.13).
  static const senderDeleted = 'chatSenderDeleted';
  static const joinGeneralChannel = 'joinGeneralChannel';
  static const generalChannelJoined = 'generalChannelJoined';
  static const generalChannelJoinRejected = 'generalChannelJoinRejected';
  // No payload: refetch the playable maps (3.6.2.26).
  static const mapsChanged = 'maps.changed';
}
