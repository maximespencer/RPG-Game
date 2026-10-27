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
    // Client to server: the account just equipped another username effect.
    NameColorChanged = 'chatNameColorChanged',
    // Server to everyone, {userId, nameColor}: repaint that account's messages with its new effect.
    SenderNameColorChanged = 'chatSenderNameColorChanged',
}
