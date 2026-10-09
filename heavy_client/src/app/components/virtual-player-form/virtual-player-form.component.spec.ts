import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProfileType } from '@common/enums/profile-type.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { VirtualPlayerFormComponent } from './virtual-player-form.component';

describe('VirtualPlayerFormComponent', () => {
    let component: VirtualPlayerFormComponent;
    let fixture: ComponentFixture<VirtualPlayerFormComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [VirtualPlayerFormComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(VirtualPlayerFormComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should set selectedProfile when chooseProfile is called', () => {
        component['chooseProfile'](ProfileType.Aggressive);
        expect(component['selectedProfile']).toBe(ProfileType.Aggressive);
    });

    it('should emit addVirtualPlayerEvent when selectedProfile is set', () => {
        const emitSpy = spyOn(component['addVirtualPlayerEvent'], 'emit');
        component['selectedProfile'] = ProfileType.Defensive;

        component['addVirtualPlayer']();

        expect(emitSpy).toHaveBeenCalledWith(ProfileType.Defensive);
    });

    it('should not emit addVirtualPlayerEvent when no profile is selected', () => {
        const emitSpy = spyOn(component['addVirtualPlayerEvent'], 'emit');
        component['selectedProfile'] = null;

        component['addVirtualPlayer']();

        expect(emitSpy).not.toHaveBeenCalled();
    });

    it('should contain both Aggressive and Defensive profiles in profileType enum', () => {
        expect(Object.values(component['profileType'])).toContain(ProfileType.Aggressive);
        expect(Object.values(component['profileType'])).toContain(ProfileType.Defensive);
    });
});
