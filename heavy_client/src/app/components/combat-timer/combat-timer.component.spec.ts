import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CombatTimerComponent } from './combat-timer.component';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { Subject } from 'rxjs';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('CombatTimerComponent', () => {
  let component: CombatTimerComponent;
  let fixture: ComponentFixture<CombatTimerComponent>;
  let mockCombatSocketService: jasmine.SpyObj<CombatSocketService>;
  let mockTimerTick$: Subject<{ remaining: number }>;

  beforeEach(async () => {
    mockTimerTick$ = new Subject<{ remaining: number }>();
    mockCombatSocketService = jasmine.createSpyObj<CombatSocketService>(
      'mockCombatSocketService',
      ['onCombatTimerTick']
    );
    mockCombatSocketService.onCombatTimerTick.and.returnValue(mockTimerTick$.asObservable());

    await TestBed.configureTestingModule({
      imports: [CombatTimerComponent],
      providers: [provideFrenchTranslations(), { provide: CombatSocketService, useValue: mockCombatSocketService }],
    }).compileComponents();

    fixture = TestBed.createComponent(CombatTimerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should update remaining time when combat timer emits', () => {
    const mockTime = 42;
    const mockRemaining = { remaining: mockTime };
    expect(component['remaining']).toBe(0);

    mockTimerTick$.next(mockRemaining);
    fixture.detectChanges();

    expect(component['remaining']).toBe(mockTime);
  });
});
