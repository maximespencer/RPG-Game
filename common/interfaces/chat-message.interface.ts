export interface ChatMessage {
    /** Stable server id. Used to merge history with live events without duplicates. */
    id?: number;
    sender: string;
    content: string;
    time: string;
    /** ISO timestamp assigned by the server. `time` remains the localized display value. */
    createdAt?: string;
    // Stamped by the server from the socket's session, never trusted from the client: it is what
    // lets a deleted account's messages be found and anonymized (3.3.1.13).
    senderId?: string;
    // A ProfileAvatarEnum path, or the public URL of an uploaded/captured photo (3.4.1.3).
    senderAvatar?: string | null;
    // The sender's equipped username color: a name-color item id, null for the default color.
    senderNameColor?: string | null;
}
