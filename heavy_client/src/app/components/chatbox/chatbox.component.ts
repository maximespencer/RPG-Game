import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { isBlankChatText } from '@app/interfaces/chat/chat-state';
import { DELETED_SENDER_NAME, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatMessage } from '@common/interfaces/chat-message.interface';

@Component({
    selector: 'app-chatbox',
    imports: [TranslatePipe, CommonModule, FormsModule, MatIconModule, NameColorPipe],
    templateUrl: './chatbox.component.html',
    styleUrls: ['./chatbox.component.scss'],
})
export class ChatBoxComponent implements AfterViewChecked, OnChanges {
    @Input() userId: string | null = null;
    @Input() disabled = false;
    @Input() messages: ChatMessage[] = [];
    @Input() newMessage = '';
    @Output() draftChange = new EventEmitter<string>();
    @Output() messageSent = new EventEmitter<string>();
    @ViewChild('messagesContainer') messagesContainer?: ElementRef<HTMLDivElement>;
    @ViewChild('messageInput') messageInput?: ElementRef<HTMLInputElement>;

    // Old URLs of photos since replaced or removed: their messages fall back to the placeholder.
    protected readonly brokenAvatars = new Set<string>();
    // What a deleted account's messages are stored under; shown in the current language (3.3.1.13).
    protected readonly deletedSender = DELETED_SENDER_NAME;
    private shouldScroll = true;

    constructor(private readonly translate: TranslateService) {}

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.messages) this.shouldScroll = true;
    }

    ngAfterViewChecked(): void {
        if (!this.shouldScroll) return;
        this.scrollToBottom();
        this.shouldScroll = false;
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

    private scrollToBottom(): void {
        const container = this.messagesContainer?.nativeElement;
        if (container) container.scrollTop = container.scrollHeight;
    }
}
