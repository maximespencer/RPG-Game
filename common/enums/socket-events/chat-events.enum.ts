export enum ChatEvents {
    SendMessage = 'sendMessage',
    ReceiveMessage = 'receiveMessage',
    SendLog = 'sendLog',
    JoinGeneralChannel = 'joinGeneralChannel',
    GeneralChannelJoined = 'generalChannelJoined',
    GeneralChannelJoinRejected = 'generalChannelJoinRejected',
    WatchSession = 'watchSession',
    SessionRevoked = 'sessionRevoked',
    SessionExpired = 'sessionExpired',
    SenderDeleted = 'chatSenderDeleted',
}
