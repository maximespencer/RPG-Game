import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TimerComponent } from './timer.component';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { Subject } from 'rxjs';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('TimerComponent', () => {
  let component: TimerComponent;
  let fixture: ComponentFixture<TimerComponent>;
  let mockTurnSocketService: jasmine.SpyObj<TurnSocketService>;
  let mockTimerTick$: Subject<{ remaining: number }>;

  beforeEach(async () => {
    mockTimerTick$ = new Subject<{ remaining: number }>();
    mockTurnSocketService = jasmine.createSpyObj<TurnSocketService>(
      'mockTurnSocketService',
      ['onTimerTick']
    );
    mockTurnSocketService.onTimerTick.and.returnValue(mockTimerTick$.asObservable());

    await TestBed.configureTestingModule({
      imports: [TimerComponent],
      providers: [provideFrenchTranslations(), { provide: TurnSocketService, useValue: mockTurnSocketService }],
    }).compileComponents();

    fixture = TestBed.createComponent(TimerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should update remaining time when timer emits', () => {
    const mockTime = 42;
    const mockRemaining = { remaining: mockTime };
    expect(component['remaining']).toBe(0);

    mockTimerTick$.next(mockRemaining);
    fixture.detectChanges();

    expect(component['remaining']).toBe(mockTime);
  });
});
