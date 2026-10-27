import { ChatMessage } from './chat-message.interface';

export interface ChatHistoryRequest {
    roomId: string;
    beforeId?: number;
}

export interface ChatHistoryPage {
    roomId: string;
    messages: ChatMessage[];
    isFirstPage: boolean;
    nextBeforeId?: number;
    hasMore: boolean;
}
