import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { isBlankChatText } from '@app/interfaces/chat/chat-state';
import { DELETED_SENDER_NAME, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatboxTabs } from '@common/enums/chatbox-tabs.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';

@Component({
    selector: 'app-chatbox',
    imports: [TranslatePipe, CommonModule, FormsModule, MatIconModule, NameColorPipe],
    templateUrl: './chatbox.component.html',
    styleUrls: ['./chatbox.component.scss'],
})
export class ChatBoxComponent implements AfterViewChecked, OnChanges {
    @Input() playerName = '';
    @Input() userId: string | null = null;
    @Input() disabled = false;
    @Input() showJournal = true;
    @Input() isJournalActive = false;
    @Input() messages: ChatMessage[] = [];
    @Input() newMessage = '';
    @Input() logs: JournalLog[] = [];
    @Output() draftChange = new EventEmitter<string>();
    @Output() messageSent = new EventEmitter<string>();
    @ViewChild('messagesContainer') messagesContainer?: ElementRef<HTMLDivElement>;
    @ViewChild('logsContainer') logsContainer?: ElementRef<HTMLDivElement>;
    @ViewChild('messageInput') messageInput?: ElementRef<HTMLInputElement>;

    protected chatboxTabs = ChatboxTabs;
    protected activeTab: ChatboxTabs.Chat | ChatboxTabs.Journal = ChatboxTabs.Chat;
    protected filterByMentionOnly = false;
    // Old URLs of photos since replaced or removed: their messages fall back to the placeholder.
    protected readonly brokenAvatars = new Set<string>();
    // What a deleted account's messages are stored under; shown in the current language (3.3.1.13).
    protected readonly deletedSender = DELETED_SENDER_NAME;
    private shouldScroll = true;

    constructor(private readonly translate: TranslateService) {}

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.messages || changes.logs) this.shouldScroll = true;
    }

    ngAfterViewChecked(): void {
        if (!this.shouldScroll) return;
        this.scrollToBottom();
        this.shouldScroll = false;
    }

    protected switchTab(tab: ChatboxTabs): void {
        if (tab === ChatboxTabs.Journal && !this.isJournalActive) return;
        this.activeTab = tab;
        this.shouldScroll = true;
    }

    protected updateDraft(value: string): void {
        this.newMessage = value;
        this.draftChange.emit(value);
    }

    protected sendMessage(): void {
        if (this.disabled) return;
        if (!this.isDraftBlank) {
            if (this.newMessage.length > MAX_MESSAGE_LENGTH) alert(this.translate.instant('chat.messageTooLong'));
            else this.messageSent.emit(this.newMessage);
        }
        // Retain the caret even when validation refuses a draft or the user clicks Envoyer.
        this.messageInput?.nativeElement.focus();
    }

    // By account id: comparing names would flip a message's side after a rename (3.3.1).
    protected isOwn(message: ChatMessage): boolean {
        return !!this.userId && message.senderId === this.userId;
    }

    protected get isDraftBlank(): boolean {
        return isBlankChatText(this.newMessage);
    }

    protected stopGameShortcuts(event: KeyboardEvent): void {
        event.stopPropagation();
        event.stopImmediatePropagation();
    }

    protected get visibleLogs(): JournalLog[] {
        const logs = this.logs.filter((log) => log.visibleTo.includes('all') || log.visibleTo.includes(this.playerName));
        return this.filterByMentionOnly
            ? logs.filter((log) => log.mentionedPlayers.includes('all') || log.mentionedPlayers.includes(this.playerName))
            : logs;
    }

    private scrollToBottom(): void {
        const container = this.activeTab === ChatboxTabs.Chat ? this.messagesContainer?.nativeElement : this.logsContainer?.nativeElement;
        if (container) container.scrollTop = container.scrollHeight;
    }
}
