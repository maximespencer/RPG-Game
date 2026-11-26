import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { UserBadgeComponent } from './user-badge.component';

describe('UserBadgeComponent', () => {
    let component: UserBadgeComponent;
    let fixture: ComponentFixture<UserBadgeComponent>;
    let routerSpy: jasmine.SpyObj<Router>;
    let logOutSpy: jasmine.Spy<() => Promise<void>>;
    let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
    let currentUser$: BehaviorSubject<UserProfile | null>;

    const mockProfile: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };

    beforeEach(async () => {
        currentUser$ = new BehaviorSubject<UserProfile | null>(mockProfile);
        routerSpy = jasmine.createSpyObj('Router', ['navigate'], { url: '/character/map-1/room-1?inProgress=true' });
        logOutSpy = jasmine.createSpy('logOut').and.resolveTo();
        supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['getAvatarPublicUrl']);
        supabaseServiceSpy.getAvatarPublicUrl.and.callFake((path: string) => `https://storage.example.test/avatars/${path}`);

        await TestBed.configureTestingModule({
            imports: [UserBadgeComponent],
            providers: [
                { provide: Router, useValue: routerSpy },
                { provide: AuthStateService, useValue: { currentUser$, logOut: logOutSpy } },
                { provide: SupabaseService, useValue: supabaseServiceSpy },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(UserBadgeComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should render the current user avatar and username', () => {
        const compiled = fixture.debugElement.nativeElement;
        expect(compiled.querySelector('.user-name').textContent).toContain('Player');
    });

    it('should render the custom avatar photo instead of the predefined one when set', () => {
        currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
        fixture.detectChanges();

        const img = fixture.debugElement.nativeElement.querySelector('.user-avatar') as HTMLImageElement;
        expect(img.src).toBe('https://storage.example.test/avatars/user-1/avatar.jpg');
        expect(supabaseServiceSpy.getAvatarPublicUrl).toHaveBeenCalledWith('user-1/avatar.jpg');
    });

    it('should navigate to /account, remembering this page for Back, when the identity is clicked', async () => {
        await component.goToAccount();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], { state: { returnUrl: '/character/map-1/room-1?inProgress=true' } });
    });

    it('should not remember a page that must not be returned to (accountBackHome), so Back leads home', async () => {
        component.accountBackHome = true;
        await component.goToAccount();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], { state: {} });
    });

    it('should navigate to /account on the preferences tab when the settings button is clicked', async () => {
        await component.goToPreferences();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], {
            state: { returnUrl: '/character/map-1/room-1?inProgress=true', tab: AccountTab.Preferences },
        });
    });

    it('should sign out and navigate to /welcome with a toast when logging out', async () => {
        await component.logout();

        expect(logOutSpy).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/welcome'], jasmine.objectContaining({ state: jasmine.any(Object) }));
    });

    it('should run beforeLeave before signing out', async () => {
        const beforeLeave = jasmine.createSpy('beforeLeave');
        component.beforeLeave = beforeLeave;

        await component.logout();

        expect(beforeLeave).toHaveBeenCalledBefore(logOutSpy);
    });

    describe('with a leave warning', () => {
        let beforeLeave: jasmine.Spy;

        beforeEach(() => {
            beforeLeave = jasmine.createSpy('beforeLeave');
            component.beforeLeave = beforeLeave;
            component.leaveWarning = 'Tu es sur le point de quitter la salle d’attente. Continuer ?';
        });

        it('should ask before going to /account, and stay put until confirmed', async () => {
            await component.goToAccount();

            expect(component.pendingLeave).not.toBeNull();
            expect(beforeLeave).not.toHaveBeenCalled();
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });

        it('should leave then go to /account once confirmed', async () => {
            await component.goToAccount();
            await component.confirmLeave();

            expect(beforeLeave).toHaveBeenCalledBefore(routerSpy.navigate);
            // The page was left for good: Back from the account page can't return to it.
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], { state: {} });
            expect(component.pendingLeave).toBeNull();
        });

        it('should stay in place when cancelled', async () => {
            await component.goToAccount();
            component.cancelLeave();

            expect(component.pendingLeave).toBeNull();
            expect(beforeLeave).not.toHaveBeenCalled();
            expect(routerSpy.navigate).not.toHaveBeenCalled();
        });

        it('should ask before opening the preferences too', async () => {
            await component.goToPreferences();
            expect(routerSpy.navigate).not.toHaveBeenCalled();

            await component.confirmLeave();
            expect(beforeLeave).toHaveBeenCalledBefore(routerSpy.navigate);
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/account'], { state: { tab: AccountTab.Preferences } });
        });

        it('should ask before logging out too', async () => {
            await component.logout();
            expect(logOutSpy).not.toHaveBeenCalled();

            await component.confirmLeave();
            expect(beforeLeave).toHaveBeenCalledBefore(logOutSpy);
        });
    });

    it('should render nothing when there is no current user', () => {
        currentUser$.next(null);
        fixture.detectChanges();
        const compiled = fixture.debugElement.nativeElement;
        expect(compiled.querySelector('.user-badge')).toBeNull();
    });
});
