import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Avatar } from '@common/interfaces/avatar.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-avatar-selector',
    imports: [TranslatePipe],
    templateUrl: './avatar-selector.component.html',
    styleUrls: ['./avatar-selector.component.scss'],
})
export class AvatarSelectorComponent {
    @Output() avatarSelected: EventEmitter<Avatar> = new EventEmitter<Avatar>();
    @Input() selectedAvatar?: Avatar | null;
    @Input() avatars: Avatar[] = [];

    selectAvatar(avatar: Avatar): void {
        this.avatarSelected.emit(avatar);
    }

    protected canAvatarBeSelected(avatar: Avatar): boolean {
        const isTaken = this.selectedAvatar?.isTaken;
        return !isTaken && avatar.avatar === this.selectedAvatar?.avatar;
    }
}
