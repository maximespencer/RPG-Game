import { TranslatePipe } from '@ngx-translate/core';
import { AsyncPipe } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { ChatPanelComponent } from '@app/components/chat-panel/chat-panel.component';
import { ChatAnchor, ChatAnchorService } from '@app/services/chat-anchor/chat-anchor.service';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { ChatWindowService } from '@app/services/chat-window/chat-window.service';
import { Subscription } from 'rxjs';

// Below this height (many players listed), the space under the list is too small for the chat.
const MIN_ANCHORED_HEIGHT = 200;

@Component({
    selector: 'app-chat-shell',
    imports: [TranslatePipe, AsyncPipe, MatIconModule, ChatPanelComponent, AlertModalComponent],
    templateUrl: './chat-shell.component.html',
    styleUrl: './chat-shell.component.scss',
})
export class ChatShellComponent implements OnDestroy {
    protected readonly alertType = AlertType.Error;
    protected isExpanded = false;
    private wasDetached = false;
    private readonly modeSubscription: Subscription;
    private readonly stateSubscription: Subscription;

    constructor(
        protected readonly chat: ChatSessionService,
        protected readonly window: ChatWindowService,
        protected readonly chatAnchor: ChatAnchorService,
        private readonly host: ElementRef<HTMLElement>,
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

    // A click anywhere outside the drawer closes it, so it no longer covers the page or its modals.
    @HostListener('document:pointerdown', ['$event'])
    protected closeOnOutsideClick(event: PointerEvent): void {
        if (!this.isExpanded) return;
        const target = event.target as Node | null;
        if (target && this.host.nativeElement.contains(target)) return;
        this.isExpanded = false;
    }

    ngOnDestroy(): void {
        this.modeSubscription.unsubscribe();
        this.stateSubscription.unsubscribe();
    }

    // Too little room under the player list: the drawer opens in its usual place instead.
    protected usableAnchor(anchor: ChatAnchor | null): ChatAnchor | null {
        return anchor && anchor.height >= MIN_ANCHORED_HEIGHT && anchor.width > 0 ? anchor : null;
    }

    // Anchored (game page), the drawer opens over the given spot: as wide and as tall as it.
    protected anchorStyle(anchor: ChatAnchor | null): Record<string, string> | null {
        if (!anchor) return null;
        return {
            top: `${anchor.top}px`,
            right: `${anchor.right}px`,
            height: `${anchor.height}px`,
            '--drawer-panel-width': `${anchor.width}px`,
            '--drawer-panel-height': `${anchor.height}px`,
        };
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
