import { Injectable } from '@angular/core';
import { DELETED_SENDER_NAME } from '@common/constants/consts';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';

// Shares the `chat-` prefix of the channel histories without being one.
const ACCOUNT_KEY = 'chat-account';

@Injectable({
    providedIn: 'root',
})
export class ChatboxStateService {
    private messagesMap = new Map<string, ChatMessage[]>();
    private logsMap = new Map<string, JournalLog[]>();

    setAccount(userId: string | null): void {
        if (userId && sessionStorage.getItem(ACCOUNT_KEY) === userId) return;
        this.clear();
        if (userId) sessionStorage.setItem(ACCOUNT_KEY, userId);
    }

    clearRoom(roomId: string): void {
        this.messagesMap.delete(roomId);
        this.logsMap.delete(roomId);
        sessionStorage.removeItem(`chat-${roomId}`);
        sessionStorage.removeItem(`log-${roomId}`);
    }

    clearMessageHistory(): void {
        this.messagesMap.clear();
        for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith('chat-') && key !== ACCOUNT_KEY) sessionStorage.removeItem(key);
        }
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
        const duplicate = message.id !== undefined && messages.some((current) => current.id === message.id);
        if (!duplicate) messages.push(message);
        this.messagesMap.set(roomId, messages);
        sessionStorage.setItem(`chat-${roomId}`, JSON.stringify(messages));
    }

    setMessages(roomId: string, messages: ChatMessage[]): void {
        this.messagesMap.set(roomId, [...messages]);
        sessionStorage.setItem(`chat-${roomId}`, JSON.stringify(messages));
    }

    loadMessages(roomId: string): void {
        const saved = sessionStorage.getItem(`chat-${roomId}`);
        if (saved) this.messagesMap.set(roomId, JSON.parse(saved));
    }

    // Every channel this session kept, including ones only in sessionStorage (3.3.1.13).
    anonymizeSender(userId: string): void {
        this.rewriteSender(userId, (message) => ({ ...message, sender: DELETED_SENDER_NAME, senderAvatar: null }));
    }

    // Past messages show the username effect their sender wears now, not the one worn when sent.
    recolorSender(userId: string, nameColor: string | null): void {
        this.rewriteSender(userId, (message) => ({ ...message, senderNameColor: nameColor }));
    }

    private rewriteSender(userId: string, rewrite: (message: ChatMessage) => ChatMessage): void {
        for (const key of Object.keys(sessionStorage)) {
            const roomId = key.slice('chat-'.length);
            if (key.startsWith('chat-') && key !== ACCOUNT_KEY && !this.messagesMap.has(roomId)) this.loadMessages(roomId);
        }
        for (const [roomId, messages] of this.messagesMap) {
            if (!messages.some((message) => message.senderId === userId)) continue;
            const rewritten = messages.map((message) => (message.senderId === userId ? rewrite(message) : message));
            this.messagesMap.set(roomId, rewritten);
            sessionStorage.setItem(`chat-${roomId}`, JSON.stringify(rewritten));
        }
    }

    updateSenderIdentity(userId: string, username: string, avatar: string | null): void {
        for (const key of Object.keys(sessionStorage)) {
            const roomId = key.slice('chat-'.length);
            if (key.startsWith('chat-') && key !== ACCOUNT_KEY && !this.messagesMap.has(roomId)) this.loadMessages(roomId);
        }
        for (const [roomId, messages] of this.messagesMap) {
            if (!messages.some((message) => message.senderId === userId)) continue;
            const updated = messages.map((message) =>
                message.senderId === userId ? { ...message, sender: username, senderAvatar: avatar } : message,
            );
            this.setMessages(roomId, updated);
        }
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
