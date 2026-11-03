import { AvatarEnum } from '../../enums/avatar.enum';

export interface FriendProfileSummary {
    id: string;
    username: string;
    avatar: AvatarEnum;
    customAvatarPath?: string | null;
    isOnline: boolean;
    // The equipped username color: a name-color item id, null for the default color.
    nameColor?: string | null;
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
    isFriend?: boolean;
    isBlocked?: boolean;
    pendingRelationship: PendingRelationship;
    requestId?: string;
}

export type FriendsChangeKind = 'requestReceived' | 'requestAccepted' | 'requestRejected' | 'requestCancelled' | 'friendRemoved' | 'presenceChanged' | 'blockingChanged';

export type FriendsChangedPayload =
    | { kind: 'requestReceived' | 'requestRejected' | 'requestCancelled'; requestId: string }
    | { kind: Exclude<FriendsChangeKind, 'requestReceived' | 'requestRejected' | 'requestCancelled'>; silent?: boolean };
