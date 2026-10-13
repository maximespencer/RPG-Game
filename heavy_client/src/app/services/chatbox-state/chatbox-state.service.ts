import { Injectable } from '@angular/core';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';

@Injectable({
    providedIn: 'root',
})
export class ChatboxStateService {
    private messagesMap = new Map<string, ChatMessage[]>();
    private logsMap = new Map<string, JournalLog[]>();

    setAccount(userId: string | null): void {
        if (userId && sessionStorage.getItem('chat-account') === userId) return;
        this.clear();
        if (userId) sessionStorage.setItem('chat-account', userId);
    }

    clearRoom(roomId: string): void {
        this.messagesMap.delete(roomId);
        this.logsMap.delete(roomId);
        sessionStorage.removeItem(`chat-${roomId}`);
        sessionStorage.removeItem(`log-${roomId}`);
    }

    clear(): void {
        this.messagesMap.clear();
        this.logsMap.clear();
        for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith('chat-') || key.startsWith('log-')) sessionStorage.removeItem(key);
        }
    }

    getMessages(roomId: string): ChatMessage[] {
        return this.messagesMap.get(roomId) ?? [];
    }

    addMessage(roomId: string, message: ChatMessage): void {
        const messages = this.getMessages(roomId);
        messages.push(message);
        this.messagesMap.set(roomId, messages);
        sessionStorage.setItem(`chat-${roomId}`, JSON.stringify(messages));
    }

    loadMessages(roomId: string): void {
        const saved = sessionStorage.getItem(`chat-${roomId}`);
        if (saved) this.messagesMap.set(roomId, JSON.parse(saved));
    }

    getLogs(roomId: string): JournalLog[] {
        return this.logsMap.get(roomId) ?? [];
    }

    addLog(roomId: string, message: JournalLog): void {
        const messages = this.getLogs(roomId);
        messages.push(message);
        this.logsMap.set(roomId, messages);
        sessionStorage.setItem(`log-${roomId}`, JSON.stringify(messages));
    }

    loadLogs(roomId: string): void {
        const saved = sessionStorage.getItem(`log-${roomId}`);
        if (saved) this.logsMap.set(roomId, JSON.parse(saved));
    }
}
