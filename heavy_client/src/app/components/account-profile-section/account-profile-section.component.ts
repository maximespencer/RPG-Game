import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfilePictureSelectorComponent } from '@app/components/profile-picture-selector/profile-picture-selector.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { ProfileAvatar } from '@common/interfaces/profile-avatar.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-account-profile-section',
    imports: [FormsModule, ProfilePictureSelectorComponent, NoWhitespaceDirective, TranslatePipe],
    templateUrl: './account-profile-section.component.html',
    styleUrl: './account-profile-section.component.scss',
})
export class AccountProfileSectionComponent {
    @Input() avatars: ProfileAvatar[] = [];
    @Input() editUsername = '';
    @Input() usernameError: string | null = null;
    @Input() isUsernameSaveDisabled = true;
    @Input() editEmail = '';
    @Input() emailError: string | null = null;
    @Input() isEmailSaveDisabled = true;
    @Input() editAvatar: ProfileAvatar | null = null;
    @Input() avatarPreviewUrl: string | null = null;
    @Input() isAvatarSaveDisabled = true;

    @Output() usernameChanged = new EventEmitter<string>();
    @Output() usernameBlurred = new EventEmitter<void>();
    @Output() usernameSaveRequested = new EventEmitter<void>();
    @Output() emailChanged = new EventEmitter<string>();
    @Output() emailBlurred = new EventEmitter<void>();
    @Output() emailSaveRequested = new EventEmitter<void>();
    @Output() avatarSelected = new EventEmitter<ProfileAvatar>();
    @Output() avatarFileSelected = new EventEmitter<File>();
    @Output() avatarSaveRequested = new EventEmitter<void>();

    protected onUsernameChange(value: string): void {
        this.editUsername = value;
        this.usernameChanged.emit(value);
    }

    protected onEmailChange(value: string): void {
        this.editEmail = value;
        this.emailChanged.emit(value);
    }
}
