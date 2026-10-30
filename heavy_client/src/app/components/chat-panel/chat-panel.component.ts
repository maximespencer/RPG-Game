import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FormsModule } from '@angular/forms';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { ChatAction, ChatChannel, ChatState } from '@app/interfaces/chat/chat-state';

@Component({
    selector: 'app-chat-panel',
    imports: [TranslatePipe, MatIconModule, FormsModule, ChatBoxComponent],
    templateUrl: './chat-panel.component.html',
    styleUrl: './chat-panel.component.scss',
})
export class ChatPanelComponent {
    private readonly translate = inject(TranslateService);
    @Input({ required: true }) state: ChatState;
    @Input() canDetach = false;
    @Input() detached = false;
    @Output() action = new EventEmitter<ChatAction>();
    @Output() changeMode = new EventEmitter<void>();
    @Output() manage = new EventEmitter<{ action: 'list' | 'create' | 'join' | 'leave' | 'delete'; value: string }>();
    protected channelFilter = '';
    protected newChannelName = '';

    protected select(channel: ChatChannel): void {
        const current = this.channelState(channel);
        if (current) this.action.emit({ type: 'select', channel, version: current.version });
    }

    protected unread(channel: ChatChannel): number {
        return this.state.unread[channel] ?? 0;
    }

    protected edit(type: 'draft' | 'send', channel: ChatChannel, text: string): void {
        const current = this.channelState(channel);
        if (current) this.action.emit({ type, channel, version: current.version, text });
    }

    protected createChannel(): void {
        const name = this.newChannelName.trim();
        if (!name) return;
        this.manage.emit({ action: 'create', value: name });
        this.newChannelName = '';
    }

    protected channelState(channel: ChatChannel) {
        return channel === 'general' || channel === 'party' ? this.state[channel] : this.state.user[channel];
    }

    protected get activeChannelName(): string {
        if (this.state.activeChannel === 'general') return this.translate.instant('chat.general');
        if (this.state.activeChannel === 'party') return this.translate.instant('chat.party');
        return this.state.userChannels.find((channel) => channel.id === this.state.activeChannel)?.name
            ?? this.translate.instant('chat.channel');
    }

    protected get hasMemberChannels(): boolean {
        return this.memberChannels.length > 0;
    }

    protected get hasAvailableChannels(): boolean {
        return this.availableChannels.length > 0;
    }

    protected get memberChannels() {
        return this.state.userChannels.filter((channel) => channel.isMember && this.matchesFilter(channel.name));
    }

    protected get availableChannels() {
        return this.state.userChannels.filter((channel) => !channel.isMember && this.matchesFilter(channel.name));
    }

    protected get channelErrorKey(): string {
        return this.state.userChannelError === 'nameTaken' ? 'chat.channelNameTaken' : 'chat.channelManagementError';
    }

    private matchesFilter(name: string): boolean {
        return name.toLocaleLowerCase().includes(this.channelFilter.trim().toLocaleLowerCase());
    }
}
