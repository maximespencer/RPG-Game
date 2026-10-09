import { CommonModule } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { ActiveGameRoomService } from '@app/services/active-game-room/active-game-room.service';
import { GeneralChatSessionService } from '@app/services/general-chat-session/general-chat-session.service';
import { GENERAL_CHANNEL_ID } from '@common/constants/consts';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

type ChatChannel = 'general' | 'party';

@Component({
    selector: 'app-chat-shell',
    imports: [CommonModule, MatIconModule, ChatBoxComponent, TranslatePipe],
    templateUrl: './chat-shell.component.html',
    styleUrl: './chat-shell.component.scss',
})
export class ChatShellComponent implements OnDestroy {
    protected readonly generalChannelId = GENERAL_CHANNEL_ID;
    protected readonly username$ = this.generalChatSession.username$;
    protected readonly isJoined$ = this.generalChatSession.isJoined$;
    protected readonly isInGame$ = this.activeGameRoom.isInGame$;
    protected isExpanded = false;
    protected activeChannel: ChatChannel = 'general';
    protected partyRoomId: string | null = null;

    private readonly partyRoomSub: Subscription;

    constructor(
        private readonly generalChatSession: GeneralChatSessionService,
        private readonly activeGameRoom: ActiveGameRoomService,
    ) {
        this.partyRoomSub = this.activeGameRoom.roomId$.subscribe((roomId) => {
            this.partyRoomId = roomId;
            if (!roomId) {
                this.activeChannel = 'general';
            }
        });
    }

    ngOnDestroy(): void {
        this.partyRoomSub.unsubscribe();
    }

    protected toggleExpanded(): void {
        this.isExpanded = !this.isExpanded;
    }

    protected selectChannel(channel: ChatChannel): void {
        this.activeChannel = channel;
    }
}
