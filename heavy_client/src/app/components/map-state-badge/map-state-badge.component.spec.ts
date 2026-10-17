import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapState } from '@common/enums/map-state.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { MapStateBadgeComponent } from './map-state-badge.component';

describe('MapStateBadgeComponent', () => {
    let fixture: ComponentFixture<MapStateBadgeComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [MapStateBadgeComponent], providers: [provideTranslateService()] }).compileComponents();
        fixture = TestBed.createComponent(MapStateBadgeComponent);
    });

    it('should show the label and icon of each state', () => {
        const expected: [MapState, string, string][] = [
            [MapState.Public, 'mapState.public', 'public'],
            [MapState.Private, 'mapState.private', 'lock'],
            [MapState.Shared, 'mapState.shared', 'group'],
        ];

        for (const [state, label, icon] of expected) {
            fixture.componentRef.setInput('state', state);
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.label').textContent).toBe(label);
            expect(fixture.nativeElement.querySelector('mat-icon').textContent.trim()).toBe(icon);
        }
    });
});
