import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { MainPageComponent } from './main-page.component';

describe('MainPageComponent', () => {
    let component: MainPageComponent;
    let fixture: ComponentFixture<MainPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        await TestBed.configureTestingModule({
            imports: [MainPageComponent],
            providers: [
                { provide: WalletStoreService, useValue: { balance: signal<number | null>(null) } },
                { provide: Router, useValue: routerSpy },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
                { provide: FriendshipStoreService, useValue: { pendingIncomingCount: signal(2) } },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MainPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should navigate to /creation', () => {
        component.goToCreation();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/creation']);
    });

    it('should navigate to /admin', () => {
        component.goToAdmin();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
    });

    it('should navigate to /join', () => {
        component.goToJoinGame();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/join']);
    });

    it('should navigate to /friends and display the pending request count', () => {
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('.friends-icon-button');
        button.click();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/friends']);
        expect(fixture.nativeElement.querySelector('.friend-badge').textContent.trim()).toBe('2');
        expect(button.classList).toContain('has-notifications');
        expect(button.getAttribute('aria-label')).toBe('friends.pendingCount');
    });

    it('should open the boutique from the balance in the shared shop button', () => {
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('.boutique-corner button');
        const amount = button.querySelector('.amount') as HTMLElement;
        expect(button.querySelector('.shop-icon')?.textContent).toBe('storefront');
        expect(fixture.nativeElement.querySelectorAll('app-wallet-balance').length).toBe(1);
        amount.click();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/boutique']);
    });
});
