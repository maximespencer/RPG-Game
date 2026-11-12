import { TranslatePipe } from '@ngx-translate/core';
import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { ChatPanelComponent } from '@app/components/chat-panel/chat-panel.component';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { ChatWindowMirrorService } from '@app/services/chat-window/chat-window-mirror.service';

@Component({
    selector: 'app-root',
    imports: [TranslatePipe, AsyncPipe, ChatPanelComponent, AlertModalComponent],
    providers: [ChatWindowMirrorService],
    templateUrl: './chat-window.component.html',
    styleUrl: './chat-window.component.scss',
})
export class ChatWindowComponent {
    protected readonly alertType = AlertType.Error;
    constructor(protected readonly chat: ChatWindowMirrorService) {}
}
