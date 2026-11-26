import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { PageHeaderComponent } from './page-header.component';

describe('PageHeaderComponent', () => {
    let component: PageHeaderComponent;
    let fixture: ComponentFixture<PageHeaderComponent>;
    let routerSpy: jasmine.SpyObj<Router>;

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);

        await TestBed.configureTestingModule({
            imports: [PageHeaderComponent, DestructiveDialogComponent],
            providers: [
                { provide: Router, useValue: routerSpy },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PageHeaderComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        fixture.detectChanges();
        expect(component).toBeTruthy();
    });

    it('should display the provided title', () => {
        const TEST_TITLE = 'Modifier une carte';
        component.title = TEST_TITLE;
        fixture.detectChanges();

        const titleEl = fixture.debugElement.query(By.css('.page-title')).nativeElement;
        expect(titleEl.textContent).toContain(TEST_TITLE);
    });

    it('should navigate immediately when there is no warn message', () => {
        component.returnPath = '/admin';
        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('.return-button'));
        button.nativeElement.click();

        expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/admin');
        expect(component.showDialog).toBeFalse();
    });

    it('should show dialog when warnMessage is not null', () => {
        component.warnMessage = 'test';
        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('.return-button'));
        button.nativeElement.click();
        fixture.detectChanges();

        expect(component.showDialog).toBeTrue();

        const dialog = fixture.debugElement.query(By.css('app-destructive-dialog'));
        expect(dialog).toBeTruthy();
    });

    it('should navigate and hide dialog when handleDialogOk is called', () => {
        component.showDialog = true;
        component.returnPath = '/admin';
        fixture.detectChanges();

        component.handleDialogOk();

        expect(component.showDialog).toBeFalse();
        expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/admin');
    });

    it('should hide dialog when handleDialogCancel is called', () => {
        component.showDialog = true;
        fixture.detectChanges();

        component.handleDialogCancel();

        expect(component.showDialog).toBeFalse();
    });

    it('should call returnFn if provided instead of navigating', () => {
        const mockReturnFn = jasmine.createSpy('returnFn');
        component.returnFn = mockReturnFn;
        component.returnPath = '/admin';
        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('.return-button'));
        button.nativeElement.click();

        expect(mockReturnFn).toHaveBeenCalled();
        expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/admin');
    });

    it('should not render the user badge by default', () => {
        fixture.detectChanges();
        expect(fixture.debugElement.query(By.css('app-user-badge'))).toBeNull();
    });

    it('should render the user badge when showUserBadge is true', () => {
        component.showUserBadge = true;
        fixture.detectChanges();
        expect(fixture.debugElement.query(By.css('app-user-badge'))).toBeTruthy();
    });

    // .page-header's backdrop-filter clips any fixed element inside it to the header strip.
    it('should draw the badge leave confirmation outside the header, then leave once confirmed', async () => {
        const beforeLeave = jasmine.createSpy('beforeLeave');
        component.showUserBadge = true;
        component.beforeLeave = beforeLeave;
        component.leaveWarning = 'Tu es sur le point de quitter la salle d’attente. Continuer ?';
        fixture.detectChanges();

        await component.userBadge?.goToAccount();
        fixture.detectChanges();

        const dialog = fixture.debugElement.query(By.css('app-destructive-dialog'));
        expect(dialog).toBeTruthy();
        expect(dialog.nativeElement.closest('.page-header')).toBeNull();
        expect(dialog.nativeElement.textContent).toContain('Tu es sur le point de quitter');

        const confirm = (dialog.nativeElement as HTMLElement).querySelectorAll('button')[1];
        confirm.click();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(beforeLeave).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], { state: {} });
        expect(fixture.debugElement.query(By.css('app-destructive-dialog'))).toBeNull();
    });
});
