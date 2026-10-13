import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from '@app/pages/app/app.component';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ElectronBridgeService } from '@app/services/electron-bridge/electron-bridge.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { provideTranslateService } from '@ngx-translate/core';

describe('AppComponent', () => {
    let fixtureMock: ComponentFixture<AppComponent>;
    let component: AppComponent;
    let authStateService: AuthStateService;
    let supabaseService: SupabaseService;
    let sessionPresenceService: SessionPresenceService;
    let electronBridgeSpy: jasmine.SpyObj<ElectronBridgeService>;
    let beforeQuitCallback: () => void;

    beforeEach(async () => {
        electronBridgeSpy = jasmine.createSpyObj('ElectronBridgeService', ['onBeforeQuit', 'notifyQuitReady']);
        electronBridgeSpy.onBeforeQuit.and.callFake((callback: () => void) => {
            beforeQuitCallback = callback;
        });

        await TestBed.configureTestingModule({
            imports: [AppComponent],
            providers: [
                provideHttpClient(),
                provideRouter([]),
                provideTranslateService(),
                { provide: ElectronBridgeService, useValue: electronBridgeSpy },
            ],
        }).compileComponents();

        fixtureMock = TestBed.createComponent(AppComponent);
        component = fixtureMock.componentInstance;
        authStateService = TestBed.inject(AuthStateService);
        supabaseService = TestBed.inject(SupabaseService);
        sessionPresenceService = TestBed.inject(SessionPresenceService);
    });

    it('should create the app', () => {
        expect(component).toBeTruthy();
    });

    it('should disable context menu from right click', () => {
        const mockEvent = new MouseEvent('contextmenu');
        const preventDefaultSpy = spyOn(mockEvent, 'preventDefault');

        component.disableRightClick(mockEvent);

        document.dispatchEvent(mockEvent);
        expect(preventDefaultSpy).toHaveBeenCalled();
    });

    describe('when Electron reports the app is actually closing', () => {
        it('should sign the user out and then notify quit-ready when a user is connected', fakeAsync(() => {
            spyOn(authStateService, 'isAuthenticated').and.returnValue(true);
            const signOutSpy = spyOn(supabaseService, 'signOut').and.resolveTo();

            beforeQuitCallback();
            tick();

            expect(signOutSpy).toHaveBeenCalled();
            expect(electronBridgeSpy.notifyQuitReady).toHaveBeenCalled();
        }));

        it('should stop session presence before signing out, so the released lease is not reported as revoked', fakeAsync(() => {
            spyOn(authStateService, 'isAuthenticated').and.returnValue(true);
            const closeSpy = spyOn(sessionPresenceService, 'close');
            const signOutSpy = spyOn(supabaseService, 'signOut').and.resolveTo();

            beforeQuitCallback();
            tick();

            expect(closeSpy).toHaveBeenCalledBefore(signOutSpy);
        }));

        it('should notify quit-ready without signing out when no user is connected', fakeAsync(() => {
            spyOn(authStateService, 'isAuthenticated').and.returnValue(false);
            const signOutSpy = spyOn(supabaseService, 'signOut').and.resolveTo();

            beforeQuitCallback();
            tick();

            expect(signOutSpy).not.toHaveBeenCalled();
            expect(electronBridgeSpy.notifyQuitReady).toHaveBeenCalled();
        }));

        it('should still notify quit-ready when signOut fails, so the app is never stuck open', fakeAsync(() => {
            spyOn(authStateService, 'isAuthenticated').and.returnValue(true);
            spyOn(supabaseService, 'signOut').and.rejectWith(new Error('unreachable'));

            beforeQuitCallback();
            tick();

            expect(electronBridgeSpy.notifyQuitReady).toHaveBeenCalled();
        }));
    });
});
