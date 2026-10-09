import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { WelcomePageComponent } from './welcome-page.component';

describe('WelcomePageComponent', () => {
    let component: WelcomePageComponent;
    let fixture: ComponentFixture<WelcomePageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let authStateSpy: jasmine.SpyObj<AuthStateService> & { currentUser$: BehaviorSubject<UserProfile | null> };

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'getCurrentNavigation']);
        routerSpy.getCurrentNavigation.and.returnValue(null);
        authStateSpy = jasmine.createSpyObj('AuthStateService', ['takeRestoreFailure']) as never;
        authStateSpy.takeRestoreFailure.and.returnValue(null);
        authStateSpy.currentUser$ = new BehaviorSubject<UserProfile | null>(null);

        await TestBed.configureTestingModule({
            imports: [WelcomePageComponent],
            providers: [
                { provide: Router, useValue: routerSpy },
                { provide: AuthStateService, useValue: authStateSpy },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['updateProfile']) },
                provideTranslateService(),
            ],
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
        expect(withToastFixture.componentInstance.toastType).toBe(AlertType.Success);
    });

    it('should use the toast type carried by the navigation state', () => {
        routerSpy.getCurrentNavigation.and.returnValue({
            extras: { state: { toast: AuthMessages.ConnectionLost, toastType: AlertType.Warning } },
        } as never);

        const withToastFixture = TestBed.createComponent(WelcomePageComponent);
        expect(withToastFixture.componentInstance.toastType).toBe(AlertType.Warning);
    });

    it('should explain as a warning why a stored session was not restored', () => {
        authStateSpy.takeRestoreFailure.and.returnValue(AuthMessages.SessionExpired);

        const restoredFixture = TestBed.createComponent(WelcomePageComponent);
        expect(restoredFixture.componentInstance.toastMessage).toBe(AuthMessages.SessionExpired);
        expect(restoredFixture.componentInstance.toastType).toBe(AlertType.Warning);
    });

    it('should prefer the navigation message and still consume the restore failure', () => {
        routerSpy.getCurrentNavigation.and.returnValue({ extras: { state: { toast: AuthMessages.LoggedOut } } } as never);
        authStateSpy.takeRestoreFailure.and.returnValue(AuthMessages.SessionExpired);
        authStateSpy.takeRestoreFailure.calls.reset();

        const withToastFixture = TestBed.createComponent(WelcomePageComponent);
        expect(withToastFixture.componentInstance.toastMessage).toBe(AuthMessages.LoggedOut);
        expect(authStateSpy.takeRestoreFailure).toHaveBeenCalledTimes(1);
    });
});
