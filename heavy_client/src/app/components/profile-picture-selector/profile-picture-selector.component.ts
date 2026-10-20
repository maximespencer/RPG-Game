import {
    Component,
    ElementRef,
    EmbeddedViewRef,
    EventEmitter,
    Input,
    OnDestroy,
    Output,
    Renderer2,
    TemplateRef,
    ViewChild,
    ViewContainerRef,
} from '@angular/core';
import { ModalDirective } from '@app/directives/modal/modal.directive';
import { ProfileAvatar } from '@common/interfaces/profile-avatar.interface';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Lets a user pick their account profile picture (shown in signup and account settings).
 * Not to be confused with `AvatarSelectorComponent`, which picks a game character's avatar.
 */
@Component({
    selector: 'app-profile-picture-selector',
    imports: [ModalDirective, TranslatePipe],
    templateUrl: './profile-picture-selector.component.html',
    styleUrls: ['./profile-picture-selector.component.scss'],
})
export class ProfilePictureSelectorComponent implements OnDestroy {
    @Output() avatarSelected: EventEmitter<ProfileAvatar> = new EventEmitter<ProfileAvatar>();
    @Output() fileSelected: EventEmitter<File> = new EventEmitter<File>();
    @Input() selectedAvatar?: ProfileAvatar | null;
    @Input() avatars: ProfileAvatar[] = [];
    @Input() required = false;
    /** Object URL for a locally picked file; takes priority over `selectedAvatar` in the trigger button. */
    @Input() customPreviewUrl?: string | null;

    @ViewChild('pickerTemplate') private pickerTemplate!: TemplateRef<unknown>;
    @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

    isPickerOpen = false;
    private pickerView?: EmbeddedViewRef<unknown>;

    constructor(
        private readonly viewContainerRef: ViewContainerRef,
        private readonly renderer: Renderer2,
    ) {}

    ngOnDestroy(): void {
        this.destroyPickerView();
    }

    openPicker(): void {
        if (this.pickerView) return;

        this.isPickerOpen = true;
        this.pickerView = this.viewContainerRef.createEmbeddedView(this.pickerTemplate);
        this.pickerView.rootNodes.forEach((node) => this.renderer.appendChild(document.body, node));
        this.pickerView.detectChanges();
    }

    closePicker(): void {
        this.isPickerOpen = false;
        this.destroyPickerView();
    }

    selectAvatar(avatar: ProfileAvatar): void {
        this.avatarSelected.emit(avatar);
        this.closePicker();
    }

    triggerFilePicker(): void {
        this.fileInput?.nativeElement.click();
    }

    onFileChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        // Clears the input so picking the same file again still fires a change event.
        input.value = '';
        if (!file) return;
        this.fileSelected.emit(file);
        this.closePicker();
    }

    protected canBeSelected(avatar: ProfileAvatar): boolean {
        const isTaken = this.selectedAvatar?.isTaken;
        return !isTaken && avatar.avatar === this.selectedAvatar?.avatar;
    }

    private destroyPickerView(): void {
        if (!this.pickerView) return;
        this.pickerView.destroy();
        this.pickerView = undefined;
    }
}
