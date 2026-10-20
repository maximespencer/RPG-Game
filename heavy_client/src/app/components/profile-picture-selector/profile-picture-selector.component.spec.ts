import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ProfileAvatar } from '@common/interfaces/profile-avatar.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { ProfilePictureSelectorComponent } from './profile-picture-selector.component';

describe('ProfilePictureSelectorComponent', () => {
    let component: ProfilePictureSelectorComponent;
    let fixture: ComponentFixture<ProfilePictureSelectorComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ProfilePictureSelectorComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(ProfilePictureSelectorComponent);
        component = fixture.componentInstance;
        component.avatars = [
            { avatar: ProfileAvatarEnum.Profile1, isTaken: false },
            { avatar: ProfileAvatarEnum.Profile2, isTaken: false },
            { avatar: ProfileAvatarEnum.Profile3, isTaken: false },
        ];
        fixture.detectChanges();
    });

    afterEach(() => {
        // The picker is portaled to document.body, so it must be torn down manually between tests.
        component.closePicker();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should open the picker when the trigger is clicked', () => {
        expect(component.isPickerOpen).toBeFalse();
        const compiled = fixture.debugElement.nativeElement;
        compiled.querySelector('.profile-picture-trigger').click();
        fixture.detectChanges();
        expect(component.isPickerOpen).toBeTrue();
    });

    it('should render all picture options once the picker is open', () => {
        component.openPicker();
        fixture.detectChanges();
        const images = document.body.querySelectorAll('.gallery img');
        expect(images.length).toBe(component.avatars.length);
    });

    it('should emit avatarSelected and close the picker when a picture is clicked', () => {
        spyOn(component.avatarSelected, 'emit');
        component.openPicker();
        fixture.detectChanges();
        const images = document.body.querySelectorAll('.gallery img') as NodeListOf<HTMLElement>;
        images[0].click();
        fixture.detectChanges();
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(component.avatars[0]);
        expect(component.isPickerOpen).toBeFalse();
    });

    it('should close the picker on escape', () => {
        component.openPicker();
        expect(component.isPickerOpen).toBeTrue();
        const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(component.isPickerOpen).toBeFalse();
    });

    // Regression: focus used to stay on the trigger behind the overlay, so Enter/Tab reached the page underneath.
    it('should move focus into the picker when it opens and give it back to the trigger when it closes', () => {
        const trigger = fixture.debugElement.nativeElement.querySelector('.profile-picture-trigger') as HTMLButtonElement;
        trigger.focus();
        component.openPicker();
        expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
        component.closePicker();
        expect(document.activeElement).toBe(trigger);
    });

    // Regression: pictures were bare <img> elements, so a keyboard user could not pick one at all.
    it('should render pictures as buttons, with taken ones disabled', () => {
        component.avatars[1].isTaken = true;
        component.openPicker();
        const buttons = document.body.querySelectorAll('.gallery button') as NodeListOf<HTMLButtonElement>;
        expect(buttons.length).toBe(component.avatars.length);
        expect(buttons[0].disabled).toBeFalse();
        expect(buttons[1].disabled).toBeTrue();
    });

    it('should close the picker when the overlay backdrop is clicked', () => {
        component.openPicker();
        fixture.detectChanges();
        (document.body.querySelector('.profile-picture-modal-overlay') as HTMLElement).click();
        expect(component.isPickerOpen).toBeFalse();
    });

    it('should not reopen an already-open picker', () => {
        component.openPicker();
        fixture.detectChanges();
        const firstOverlayCount = document.body.querySelectorAll('.profile-picture-modal-overlay').length;
        component.openPicker();
        fixture.detectChanges();
        expect(document.body.querySelectorAll('.profile-picture-modal-overlay').length).toBe(firstOverlayCount);
    });

    it('should display a message when no pictures are available', () => {
        const emptyFixture = TestBed.createComponent(ProfilePictureSelectorComponent);
        const emptyComponent = emptyFixture.componentInstance;
        emptyComponent.avatars = [];
        emptyFixture.detectChanges();
        emptyComponent.openPicker();
        emptyFixture.detectChanges();

        const paragraph = document.body.querySelector('.profile-picture-modal p');
        expect(paragraph?.textContent).toContain('profilePicture.noAvatarAvailable');
        emptyComponent.closePicker();
    });

    it('should call avatarSelected.emit when selectAvatar is called directly', () => {
        spyOn(component.avatarSelected, 'emit');
        const avatar = component.avatars[0];
        component.selectAvatar(avatar);
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(avatar);
    });

    it('should still emit avatarSelected even if the picture is not in the list', () => {
        spyOn(component.avatarSelected, 'emit');
        const fakeAvatar = 'not-in-enum' as unknown as ProfileAvatar;
        component.selectAvatar(fakeAvatar);
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(fakeAvatar);
    });

    it('should show the custom preview instead of the predefined avatar when one is set', () => {
        component.selectedAvatar = component.avatars[0];
        component.customPreviewUrl = 'blob:preview-url';
        fixture.detectChanges();

        const img = fixture.debugElement.nativeElement.querySelector('.profile-picture-preview') as HTMLImageElement;
        expect(img.src).toContain('blob:preview-url');
    });

    it('should emit fileSelected and close the picker when a file is picked', () => {
        spyOn(component.fileSelected, 'emit');
        component.openPicker();
        fixture.detectChanges();
        const file = new File(['data'], 'photo.jpg', { type: 'image/jpeg' });
        const input = document.body.querySelector('.profile-picture-file-input') as HTMLInputElement;
        Object.defineProperty(input, 'files', { value: [file] });

        input.dispatchEvent(new Event('change'));

        expect(component.fileSelected.emit).toHaveBeenCalledWith(file);
        expect(component.isPickerOpen).toBeFalse();
    });

    it('should not emit fileSelected when the file input change has no file', () => {
        spyOn(component.fileSelected, 'emit');
        component.openPicker();
        fixture.detectChanges();
        const input = document.body.querySelector('.profile-picture-file-input') as HTMLInputElement;
        Object.defineProperty(input, 'files', { value: [] });

        input.dispatchEvent(new Event('change'));

        expect(component.fileSelected.emit).not.toHaveBeenCalled();
    });

    it('should open the native file picker when the import button is clicked', () => {
        component.openPicker();
        fixture.detectChanges();
        const input = document.body.querySelector('.profile-picture-file-input') as HTMLInputElement;
        spyOn(input, 'click');

        (document.body.querySelector('.profile-picture-import-button') as HTMLElement).click();

        expect(input.click).toHaveBeenCalled();
    });

    it('should check if a picture can not be selected', () => {
        component.avatars[0].isTaken = true;
        const avatar1 = component.avatars[0];
        component.selectedAvatar = component.avatars[0];

        const canBeSelected1 = component['canBeSelected'](avatar1);
        expect(canBeSelected1).toBeFalse();

        const avatar2 = component.avatars[1];
        component.selectedAvatar = component.avatars[1];
        const canBeSelected2 = component['canBeSelected'](avatar2);
        expect(canBeSelected2).toBeTrue();
    });
});
