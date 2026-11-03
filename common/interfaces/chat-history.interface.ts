import { ChatMessage } from './chat-message.interface';

export interface ChatHistoryRequest {
    roomId: string;
    visibilityVersion?: number;
    beforeId?: number;
}

export interface ChatHistoryPage {
    roomId: string;
    visibilityVersion?: number;
    messages: ChatMessage[];
    isFirstPage: boolean;
    nextBeforeId?: number;
    hasMore: boolean;
}
