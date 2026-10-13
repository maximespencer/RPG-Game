import { TranslatePipe } from '@ngx-translate/core';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { ChatAction, ChatChannel, ChatState } from '@app/interfaces/chat/chat-state';

@Component({
    selector: 'app-chat-panel',
    imports: [TranslatePipe, MatIconModule, ChatBoxComponent],
    templateUrl: './chat-panel.component.html',
    styleUrl: './chat-panel.component.scss',
})
export class ChatPanelComponent {
    @Input({ required: true }) state: ChatState;
    @Input() canDetach = false;
    @Input() detached = false;
    @Output() action = new EventEmitter<ChatAction>();
    @Output() changeMode = new EventEmitter<void>();

    protected select(channel: ChatChannel): void {
        this.action.emit({ type: 'select', channel, version: this.state[channel].version });
    }

    protected edit(type: 'draft' | 'send', channel: ChatChannel, text: string): void {
        this.action.emit({ type, channel, version: this.state[channel].version, text });
    }
}
