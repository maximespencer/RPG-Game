import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { ChatboxStateService } from '@app/services/chatbox-state/chatbox-state.service';
import { MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatboxTabs } from '@common/enums/chatbox-tabs.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-chatbox',
    imports: [CommonModule, FormsModule, TranslatePipe],
    templateUrl: './chatbox.component.html',
    styleUrls: ['./chatbox.component.scss'],
})
export class ChatBoxComponent implements AfterViewChecked, OnChanges, OnDestroy {
    @Input() roomId!: string | null;
    @Input() playerName: string = sessionStorage.getItem('playerName') || 'Anonymous';
    @Input() isJournalActive: boolean = false;
    @Input() disabled: boolean = false;
    @Input() showJournal: boolean = true;
    @ViewChild('messagesContainer') messagesContainer!: ElementRef<HTMLDivElement>;
    @ViewChild('logsContainer') logsContainer!: ElementRef<HTMLDivElement>;
    @ViewChild('messageInput') messageInput!: ElementRef<HTMLInputElement>;

    protected chatboxTabs = ChatboxTabs;
    protected logType = LogType;

    protected messages: ChatMessage[] = [];
    protected newMessage = '';
    protected logs: JournalLog[] = [];
    protected activeTab: ChatboxTabs.Chat | ChatboxTabs.Journal = ChatboxTabs.Chat;
    private shouldScroll = false;
    protected filterByMentionOnly = false;
    private msgSub?: Subscription;
    private logSub?: Subscription;
    private static readonly invisibleContentPattern = /^[\s​-‍﻿ ]*$/;

    constructor(
        private readonly chatSocketService: ChatboxSocketService,
        private readonly chatStateService: ChatboxStateService,
        private readonly translateService: TranslateService,
    ) {}

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.roomId) {
            this.unsubscribeSocket();
            if (!this.roomId) {
                this.messages = [];
                return;
            }

            const key = this.getStorageKey();
            this.chatStateService.loadMessages(key);
            this.messages = [...this.chatStateService.getMessages(key)];

            this.chatStateService.loadLogs(key);
            this.logs = [...this.chatStateService.getLogs(key)];

            this.msgSub = this.chatSocketService.onMessage(key).subscribe((message: ChatMessage) => {
                this.messages.push(message);
                this.chatStateService.addMessage(key, message);
                this.shouldScroll = true;
            });

            this.logSub = this.chatSocketService.onLog().subscribe((message: JournalLog) => {
                this.logs.push(message);
                this.chatStateService.addLog(key, message);
                this.shouldScroll = true;
            });
        }
    }

    ngAfterViewChecked(): void {
        if (this.shouldScroll && this.messagesContainer) {
            this.scrollToBottom();
            this.shouldScroll = false;
        }

        if (this.shouldScroll && this.logsContainer) {
            this.scrollToBottom();
            this.shouldScroll = false;
        }
    }

    private scrollToBottom(): void {
        let container: HTMLDivElement | null = null;

        if (this.activeTab === ChatboxTabs.Chat) {
            container = this.messagesContainer.nativeElement;
        }

        if (this.activeTab === ChatboxTabs.Journal) {
            container = this.logsContainer.nativeElement;
        }

        if (container) {
            container.scrollTop = container.scrollHeight;
        }
    }

    protected switchTab(tab: ChatboxTabs): void {
        if (tab === ChatboxTabs.Journal && !this.isJournalActive) return;
        this.activeTab = tab;
        setTimeout(() => {
            this.scrollToBottom();
        });
    }

    protected sendMessage(): void {
        if (this.disabled) return;

        this.relayDraft();

        // Clicking Envoyer puts focus on the button, and alert() below takes it too - neither of which
        // depends on the message actually going out. Restoring focus only on the success path meant a
        // refused draft left the caret nowhere: the next keystroke went to the button instead of the
        // field, and clicking send again just did the same thing over. Losing focus is the cost of the
        // click, not of the message being sent, so it is given back on every path through here.
        this.messageInput?.nativeElement.focus();
    }

    private relayDraft(): void {
        if (ChatBoxComponent.invisibleContentPattern.test(this.newMessage) || !this.roomId) return;
        if (this.newMessage.length > MAX_MESSAGE_LENGTH) {
            alert(this.translateService.instant('chat.messageTooLong'));
            return;
        }

        const message: ChatMessage = {
            sender: this.playerName,
            content: this.newMessage.trim(),
            // Still sent for older clients that display it; up-to-date receivers stamp their own local time.
            time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
        };

        this.chatSocketService.sendMessage(this.roomId, message);
        this.newMessage = '';
        this.shouldScroll = true;
    }

    protected get isDraftBlank(): boolean {
        return ChatBoxComponent.invisibleContentPattern.test(this.newMessage);
    }

    protected stopGameShortcuts(event: KeyboardEvent): void {
        event.stopPropagation();
        event.stopImmediatePropagation();
        event.preventDefault();
    }

    protected get visibleLogs(): JournalLog[] {
        let logs = this.logs.filter((log) => log.visibleTo.includes('all') || log.visibleTo.includes(this.playerName));

        if (this.filterByMentionOnly) {
            logs = logs.filter((log) => log.mentionedPlayers.includes('all') || log.mentionedPlayers.includes(this.playerName));
        }

        return logs;
    }

    private getStorageKey(): string {
        return this.roomId ?? 'unknown-room';
    }

    private unsubscribeSocket(): void {
        if (this.msgSub) {
            this.msgSub.unsubscribe();
            this.msgSub = undefined;
        }

        if (this.logSub) {
            this.logSub.unsubscribe();
            this.logSub = undefined;
        }
    }

    ngOnDestroy(): void {
        this.unsubscribeSocket();
    }
}
