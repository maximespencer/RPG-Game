import { ChatMessage } from './chat-message.interface';

export interface ChatBroadcast {
    roomId: string;
    message: ChatMessage;
}
