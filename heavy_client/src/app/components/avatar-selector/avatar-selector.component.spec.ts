import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { AvatarSelectorComponent } from './avatar-selector.component';

describe('AvatarSelectorComponent', () => {
    let component: AvatarSelectorComponent;
    let fixture: ComponentFixture<AvatarSelectorComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AvatarSelectorComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(AvatarSelectorComponent);
        component = fixture.componentInstance;
        component.avatars = [
            { avatar: AvatarEnum.Avatar1, isTaken: false },
            { avatar: AvatarEnum.Avatar2, isTaken: false },
            { avatar: AvatarEnum.Avatar3, isTaken: false },
        ];
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should render all avatar images from AvatarEnum', () => {
        const compiled = fixture.debugElement.nativeElement;
        const images = compiled.querySelectorAll('img');
        expect(images.length).toBe(component.avatars.length);
    });

    it('should emit avatarSelected when an avatar is clicked', () => {
        spyOn(component.avatarSelected, 'emit');
        const compiled = fixture.debugElement.nativeElement;
        const images = compiled.querySelectorAll('img');
        images[0].click();
        fixture.detectChanges();
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(component.avatars[0]);
    });

    it('should display the no-avatar message when images is empty', () => {
        const emptyFixture = TestBed.createComponent(AvatarSelectorComponent);
        const emptyComponent = emptyFixture.componentInstance;
        emptyComponent.avatars = [];
        emptyFixture.detectChanges();

        const compiled = emptyFixture.debugElement.nativeElement;
        const paragraph = compiled.querySelector('p');
        expect(paragraph.textContent).toContain('profilePicture.noAvatarAvailable');
    });

    it('should call avatarSelected.emit when selectAvatar is called directly', () => {
        spyOn(component.avatarSelected, 'emit');
        const avatar = component.avatars[0];
        component.selectAvatar(avatar);
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(avatar);
    });

    it('should still emit avatarSelected even if avatar not in avatars', () => {
        spyOn(component.avatarSelected, 'emit');
        const fakeAvatar = 'not-in-enum' as unknown as Avatar;
        component.selectAvatar(fakeAvatar);
        expect(component.avatarSelected.emit).toHaveBeenCalledWith(fakeAvatar);
    });

    it('should check if an avatar can not be selected', () => {
        component.avatars[0].isTaken = true;
        const avatar1 = component.avatars[0];
        component.selectedAvatar = component.avatars[0];

        const canBeSelected1 = component['canAvatarBeSelected'](avatar1);
        expect(canBeSelected1).toBeFalse();

        const avatar2 = component.avatars[1];
        component.selectedAvatar = component.avatars[1];
        const canBeSelected2 = component['canAvatarBeSelected'](avatar2);
        expect(canBeSelected2).toBeTrue();
    });
});
