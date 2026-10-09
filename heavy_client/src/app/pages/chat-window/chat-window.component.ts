import { TranslatePipe } from '@ngx-translate/core';
import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { ChatPanelComponent } from '@app/components/chat-panel/chat-panel.component';
import { ChatWindowMirrorService } from '@app/services/chat-window/chat-window-mirror.service';

@Component({
    selector: 'app-root',
    imports: [TranslatePipe, AsyncPipe, ChatPanelComponent],
    providers: [ChatWindowMirrorService],
    templateUrl: './chat-window.component.html',
    styleUrl: './chat-window.component.scss',
})
export class ChatWindowComponent {
    constructor(protected readonly chat: ChatWindowMirrorService) {}
}
