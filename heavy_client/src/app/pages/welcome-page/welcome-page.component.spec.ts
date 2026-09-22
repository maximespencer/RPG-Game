import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { WelcomePageComponent } from './welcome-page.component';

describe('WelcomePageComponent', () => {
  let component: WelcomePageComponent;
  let fixture: ComponentFixture<WelcomePageComponent>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
    routerSpy.getCurrentNavigation.and.returnValue(null);

    await TestBed.configureTestingModule({
      imports: [WelcomePageComponent],
      providers: [{ provide: Router, useValue: routerSpy }],
    }).compileComponents();

    fixture = TestBed.createComponent(WelcomePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the team member names in the footer', () => {
    const footerText = (fixture.nativeElement.querySelector('.footer-item') as HTMLElement).textContent;

    expect(footerText).toContain('Hubert Khouzam');
    expect(footerText).toContain('Victor Popovic');
  });

  it('should navigate to /login', () => {
    component.goToLogin();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('should navigate to /signup', () => {
    component.goToSignup();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/signup']);
  });

  it('should have no toast message when navigation carries no state', () => {
    expect(component.toastMessage).toBeNull();
  });

  it('should read the toast message from the router navigation state', async () => {
    routerSpy.getCurrentNavigation.and.returnValue({ extras: { state: { toast: 'Vous avez été déconnecté.' } } } as never);

    const withToastFixture = TestBed.createComponent(WelcomePageComponent);
    expect(withToastFixture.componentInstance.toastMessage).toBe('Vous avez été déconnecté.');
  });
});
