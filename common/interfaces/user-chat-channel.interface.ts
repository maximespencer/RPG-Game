export interface UserChatChannel {
    id: string;
    name: string;
    createdBy: string;
    createdAt: string;
    isMember: boolean;
    isOwner: boolean;
}

export interface UserChatChannelsResult {
    channels: UserChatChannel[];
    filter: string;
    requestId?: number;
}

export type UserChatChannelError = 'invalidName' | 'nameTaken' | 'channelNotFound' | 'alreadyMember' | 'notMember' | 'notOwner' | 'databaseError';

export interface UserChatChannelRejected {
    action: 'list' | 'create' | 'join' | 'leave' | 'delete';
    channelId?: string;
    error: UserChatChannelError;
}
