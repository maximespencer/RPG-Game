import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-player-card',
    imports: [MatIconModule, CommonModule, TranslatePipe, NameColorPipe],
    templateUrl: './player-card.component.html',
    styleUrls: ['./player-card.component.scss'],
})
export class PlayerCardComponent {
    @Input() player!: Player | VirtualPlayer;
    @Input() isAdminView: boolean = false;
    @Input() rightSideContent: string = '';
    @Input() isMe: boolean = false;
    @Output() removePlayer = new EventEmitter<string>();

    protected botType = ProfileType;
    // A photo that fails to load (removed since): the card shows the character alone, as for a bot.
    protected brokenAccountAvatar: string | null = null;

    protected isVirtualPlayer(cardPlayer: Player | VirtualPlayer): cardPlayer is VirtualPlayer {
        return cardPlayer.isVirtual === true;
    }

    onRemoveClick() {
        this.removePlayer.emit(this.player.playerId);
    }
}
