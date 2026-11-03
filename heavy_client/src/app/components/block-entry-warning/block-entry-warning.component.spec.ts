import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { BehaviorSubject, Subject } from 'rxjs';
import { BlockEntryWarningComponent } from './block-entry-warning.component';

describe('BlockEntryWarningComponent', () => {
    let component: BlockEntryWarningComponent;
    let warnings: Subject<{ event: string; data: { roomId: string; blockWarningToken: string } }>;
    let navigation: Subject<NavigationStart>;
    let send: jasmine.Spy;
    let users: BehaviorSubject<{ id: string } | null>;
    let onObservable: jasmine.Spy;
    let navigate: jasmine.Spy;
    const warning = { event: 'joinRoom', data: { roomId: 'room', blockWarningToken: 'server-token' } };

    beforeEach(() => {
        warnings = new Subject();
        navigation = new Subject();
        send = jasmine.createSpy('send');
        users = new BehaviorSubject<{ id: string } | null>({ id: 'account' });
        onObservable = jasmine.createSpy('onObservable').and.returnValue(warnings);
        navigate = jasmine.createSpy('navigate').and.resolveTo(true);
        TestBed.configureTestingModule({
            providers: [
                { provide: SocketClientService, useValue: { onObservable, send } },
                { provide: Router, useValue: { events: navigation, navigate } },
                { provide: AuthStateService, useValue: { currentUser$: users } },
            ],
        });
        component = TestBed.runInInjectionContext(() => new BlockEntryWarningComponent());
    });

    afterEach(() => component.ngOnDestroy());

    it('waits for explicit consent before retrying the server command', () => {
        warnings.next(warning);
        expect(send).not.toHaveBeenCalled();
        component.respond(true);
        expect(send).toHaveBeenCalledWith('joinRoom', warning.data);
        expect(component.pending()).toBeNull();
    });

    it('cancels without retrying entry and returns to the room list', () => {
        warnings.next(warning);
        component.respond(false);
        expect(send).toHaveBeenCalledOnceWith('blockedEntryCancelled', { roomId: 'room' });
        expect(navigate).toHaveBeenCalledWith(['/join']);
    });

    it('discards a warning when the user navigates away', () => {
        warnings.next(warning);
        navigation.next(new NavigationStart(1, '/home'));
        component.respond(true);
        expect(send).not.toHaveBeenCalled();
    });
    it('reattaches the warning listener after logout and a fresh socket login', () => {
        users.next(null);
        warnings.next(warning);
        expect(component.pending()).toBeNull();
        const nextSocketWarnings = new Subject<typeof warning>();
        onObservable.and.returnValue(nextSocketWarnings);
        users.next({ id: 'next-account' });
        warnings.next(warning);
        expect(component.pending()).toBeNull();
        nextSocketWarnings.next(warning);
        expect(component.pending()).toEqual(warning);
    });
});
