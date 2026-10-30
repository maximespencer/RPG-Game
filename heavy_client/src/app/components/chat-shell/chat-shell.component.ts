import { TranslatePipe } from '@ngx-translate/core';
import { AsyncPipe } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ChatPanelComponent } from '@app/components/chat-panel/chat-panel.component';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { ChatWindowService } from '@app/services/chat-window/chat-window.service';
import { Subscription } from 'rxjs';

@Component({
    selector: 'app-chat-shell',
    imports: [TranslatePipe, AsyncPipe, MatIconModule, ChatPanelComponent],
    templateUrl: './chat-shell.component.html',
    styleUrl: './chat-shell.component.scss',
})
export class ChatShellComponent implements OnDestroy {
    protected isExpanded = false;
    private wasDetached = false;
    private readonly modeSubscription: Subscription;
    private readonly stateSubscription: Subscription;

    constructor(
        protected readonly chat: ChatSessionService,
        protected readonly window: ChatWindowService,
    ) {
        this.modeSubscription = window.detached$.subscribe((detached) => {
            if (this.wasDetached && !detached) this.isExpanded = true;
            this.wasDetached = detached;
        });
        this.stateSubscription = chat.state$.subscribe((state) => {
            if (!this.isExpanded || !state.unread[state.activeChannel]) return;
            queueMicrotask(() => {
                const current = this.chat.state$.value;
                if (this.isExpanded && current.activeChannel === state.activeChannel) this.chat.markRead(state.activeChannel);
            });
        });
    }

    ngOnDestroy(): void {
        this.modeSubscription.unsubscribe();
        this.stateSubscription.unsubscribe();
    }

    protected toggle(): void {
        this.isExpanded = !this.isExpanded;
        if (this.isExpanded) this.chat.markRead(this.chat.state$.value.activeChannel);
    }

    protected get unreadTotal(): number {
        return Object.values(this.chat.state$.value.unread).reduce((total, count) => total + count, 0);
    }

    protected manageChannel(command: { action: 'list' | 'create' | 'join' | 'leave' | 'delete'; value: string }): void {
        if (command.action === 'list') this.chat.listUserChannels(command.value);
        else if (command.action === 'create') this.chat.createUserChannel(command.value);
        else if (command.action === 'join') this.chat.joinUserChannel(command.value);
        else if (command.action === 'leave') this.chat.leaveUserChannel(command.value);
        else this.chat.deleteUserChannel(command.value);
    }
}
