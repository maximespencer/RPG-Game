import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatState, emptyChatState } from '@app/interfaces/chat/chat-state';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { ChatWindowService } from '@app/services/chat-window/chat-window.service';
import { BehaviorSubject } from 'rxjs';
import { ChatShellComponent } from './chat-shell.component';

describe('ChatShellComponent', () => {
    let fixture: ComponentFixture<ChatShellComponent>;
    let state$: BehaviorSubject<ChatState>;
    let detached$: BehaviorSubject<boolean>;
    let windowService: { detached$: BehaviorSubject<boolean>; error$: BehaviorSubject<string>; canDetach: boolean; detach: jasmine.Spy };
    let dispatch: jasmine.Spy;

    beforeEach(async () => {
        state$ = new BehaviorSubject<ChatState>({ ...emptyChatState(), username: 'Alice', generalJoined: true });
        detached$ = new BehaviorSubject(false);
        dispatch = jasmine.createSpy('dispatch');
        windowService = { detached$, error$: new BehaviorSubject(''), canDetach: true, detach: jasmine.createSpy('detach') };
        await TestBed.configureTestingModule({
            imports: [ChatShellComponent],
            providers: [
                provideTranslateService({ lang: 'fr' }),
                {
                    provide: ChatSessionService,
                    useValue: { state$, dispatch, markRead: jasmine.createSpy('markRead'), listUserChannels: jasmine.createSpy('listUserChannels') },
                },
                { provide: ChatWindowService, useValue: windowService },
            ],
        }).compileComponents();
        TestBed.inject(TranslateService).setTranslation('fr', { chat: { detach: 'Détacher' } });
        fixture = TestBed.createComponent(ChatShellComponent);
        fixture.detectChanges();
    });

    it('shows deletion alerts above the collapsed drawer and dismisses them', () => {
        TestBed.inject(TranslateService).setTranslation(
            'fr',
            { chat: { channelDeleted: 'Le canal « {{name}} » a été supprimé par son propriétaire.' } },
            true,
        );
        state$.next({ ...state$.value, deletedChannels: [{ id: 'deleted', name: 'Amis' }] });
        fixture.detectChanges();
        const modal = fixture.nativeElement.querySelector('app-alert-modal');
        expect(modal.textContent).toContain('Le canal « Amis » a été supprimé par son propriétaire.');
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).toBeNull();
        modal.querySelector('button').click();
        expect(dispatch).toHaveBeenCalledWith({ type: 'dismiss-deleted-channel', channelId: 'deleted' });
    });

    it('starts integrated with a collapsed drawer', () => {
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).toBeNull();
        fixture.nativeElement.querySelector('.chat-tab').click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).not.toBeNull();
    });

    it('closes the open drawer on a click outside it, but not on a click inside it', () => {
        fixture.nativeElement.querySelector('.chat-tab').click();
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.chat-panel').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).not.toBeNull();
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).toBeNull();
    });

    it('removes the entire drawer when detached and reopens it when attached', () => {
        detached$.next(true);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-shell')).toBeNull();
        detached$.next(false);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-drawer.open')).not.toBeNull();
    });

    it('offers detachment in Electron only', () => {
        fixture.nativeElement.querySelector('.window-button').click();
        expect(windowService.detach).toHaveBeenCalledTimes(1);
        windowService.canDetach = false;
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.window-button')).toBeNull();
    });

    it('renders channels from the owner state', () => {
        state$.next({ ...state$.value, partyRoomId: 'ROOM1', activeChannel: 'party' });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.party-chat')).not.toBeNull();
        fixture.nativeElement.querySelector('.general-tab').click();
        expect(dispatch).toHaveBeenCalledWith({ type: 'select', channel: 'general', version: state$.value.general.version });
        state$.next({ ...state$.value, partyRoomId: null, activeChannel: 'general' });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.party-tab')).toBeNull();
    });

    it('filters member and available channels by a case-insensitive substring', async () => {
        state$.next({
            ...state$.value,
            userChannels: [
                { id: 'user-channel:1', name: 'ppOpt', createdBy: '1', createdAt: '', isMember: true, isOwner: true },
                { id: 'user-channel:2', name: 'Open', createdBy: '2', createdAt: '', isMember: false, isOwner: false },
                { id: 'user-channel:3', name: 'Amis', createdBy: '3', createdAt: '', isMember: true, isOwner: false },
            ],
        });
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector('.channel-search input') as HTMLInputElement;
        input.value = 'op';
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
        fixture.detectChanges();

        const sidebar = fixture.nativeElement.querySelector('.channel-list').textContent;
        expect(sidebar).toContain('ppOpt');
        expect(sidebar).toContain('Open');
        expect(sidebar).not.toContain('Amis');
    });

    it('renders nothing when signed out', () => {
        state$.next(emptyChatState());
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.chat-shell')).toBeNull();
    });

    it('keeps both channel views mounted while changing selection and collapsing the drawer', () => {
        state$.next({ ...state$.value, partyRoomId: 'ROOM1', activeChannel: 'party' });
        fixture.detectChanges();
        const party = fixture.nativeElement.querySelector('.party-chat');
        const general = fixture.nativeElement.querySelector('.general-chat');
        expect(general.closest('.channel-view').hidden).toBeTrue();
        state$.next({ ...state$.value, activeChannel: 'general' });
        fixture.nativeElement.querySelector('.chat-tab').click();
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.chat-tab').click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.party-chat')).toBe(party);
        expect(fixture.nativeElement.querySelector('.general-chat')).toBe(general);
        expect(party.closest('.channel-view').hidden).toBeTrue();
        expect(fixture.nativeElement.querySelector('.chat-panel').hasAttribute('inert')).toBeTrue();
    });

    it('disables general chat until joined', async () => {
        state$.next({ ...state$.value, generalJoined: false });
        fixture.detectChanges();
        await fixture.whenStable();
        expect(fixture.nativeElement.querySelector('.general-chat input').disabled).toBeTrue();
        state$.next({ ...state$.value, generalJoined: true });
        fixture.detectChanges();
        await fixture.whenStable();
        expect(fixture.nativeElement.querySelector('.general-chat input').disabled).toBeFalse();
    });

    it('updates shared labels and an existing window error when the language changes', () => {
        const translate = TestBed.inject(TranslateService);
        windowService.error$.next('chat.windowError');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.window-button').textContent).toContain('Détacher');
        translate.setTranslation('en', { chat: { detach: 'Detach', open: 'Open chat', windowError: 'Try again' } });
        translate.use('en');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.window-button').textContent).toContain('Detach');
        expect(fixture.nativeElement.querySelector('.chat-tab').getAttribute('aria-label')).toBe('Open chat');
        expect(fixture.nativeElement.querySelector('.window-error').textContent).toBe('Try again');
    });
});
