import { AvatarEnum } from '../../enums/avatar.enum';

export interface FriendProfileSummary {
    id: string;
    username: string;
    avatar: AvatarEnum;
    customAvatarPath?: string | null;
    isOnline: boolean;
}

export interface FriendRequestSummary {
    id: string;
    profile: FriendProfileSummary;
    createdAt: string;
}

export interface FriendsSnapshot {
    friends: FriendProfileSummary[];
    incomingRequests: FriendRequestSummary[];
    outgoingRequests: FriendRequestSummary[];
}

export type PendingRelationship = 'none' | 'incoming' | 'outgoing';

export interface FriendSearchResult extends FriendProfileSummary {
    pendingRelationship: PendingRelationship;
    requestId?: string;
}

export type FriendsChangeKind = 'requestReceived' | 'requestAccepted' | 'requestRejected' | 'friendRemoved' | 'presenceChanged';

export type FriendsChangedPayload =
    { kind: 'requestReceived' | 'requestRejected'; requestId: string } | { kind: Exclude<FriendsChangeKind, 'requestReceived' | 'requestRejected'> };
