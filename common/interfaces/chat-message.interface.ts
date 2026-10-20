export interface ChatMessage {
    sender: string;
    content: string;
    time: string;
    // Stamped by the server from the socket's session, never trusted from the client: it is what
    // lets a deleted account's messages be found and anonymized (3.3.1.13).
    senderId?: string;
    // A ProfileAvatarEnum path, or the public URL of an uploaded/captured photo (3.4.1.3).
    senderAvatar?: string | null;
}
