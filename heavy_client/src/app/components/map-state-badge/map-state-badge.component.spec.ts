import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapState } from '@common/enums/map-state.enum';
import { MapStateBadgeComponent } from './map-state-badge.component';

describe('MapStateBadgeComponent', () => {
  let fixture: ComponentFixture<MapStateBadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MapStateBadgeComponent] }).compileComponents();
    fixture = TestBed.createComponent(MapStateBadgeComponent);
  });

  it('should show the label and icon of each state', () => {
    const expected: [MapState, string, string][] = [
      [MapState.Public, 'Public', 'public'],
      [MapState.Private, 'Privé', 'lock'],
      [MapState.Shared, 'Privé-partagé', 'group'],
    ];

    for (const [state, label, icon] of expected) {
      fixture.componentRef.setInput('state', state);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.label').textContent).toBe(label);
      expect(fixture.nativeElement.querySelector('mat-icon').textContent.trim()).toBe(icon);
    }
  });
});
