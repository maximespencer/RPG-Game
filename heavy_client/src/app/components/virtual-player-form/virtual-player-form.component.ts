import { Component, EventEmitter, Output } from '@angular/core';
import { ProfileType } from '@common/enums/profile-type.enum';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-virtual-player-form',
    templateUrl: './virtual-player-form.component.html',
    styleUrls: ['./virtual-player-form.component.scss'],
    imports: [TranslatePipe],
})
export class VirtualPlayerFormComponent {
    protected selectedProfile: ProfileType | null = null;
    protected profileType = ProfileType;

    @Output() protected addVirtualPlayerEvent = new EventEmitter<ProfileType>();

    protected chooseProfile(profile: ProfileType) {
        this.selectedProfile = profile;
    }

    protected addVirtualPlayer() {
        if (this.selectedProfile) {
            this.addVirtualPlayerEvent.emit(this.selectedProfile);
        }
    }
}
