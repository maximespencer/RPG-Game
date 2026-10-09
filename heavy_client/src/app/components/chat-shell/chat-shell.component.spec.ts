import { Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { ActiveGameRoomService } from '@app/services/active-game-room/active-game-room.service';
import { GeneralChatSessionService } from '@app/services/general-chat-session/general-chat-session.service';
import { GENERAL_CHANNEL_ID } from '@common/constants/consts';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';
import { ChatShellComponent } from './chat-shell.component';

@Component({
    selector: 'app-chatbox',
    template: '<div></div>',
    standalone: true,
})
class MockChatBoxComponent {
    @Input() roomId: string | null = null;
    @Input() playerName?: string;
    @Input() disabled = false;
    @Input() isJournalActive = false;
    @Input() showJournal = true;
}

describe('ChatShellComponent', () => {
    let fixture: ComponentFixture<ChatShellComponent>;
    let roomId$: Subject<string | null>;

    function setup(username: string | null, isJoined: boolean, partyRoomId: string | null, isInGame: boolean): void {
        roomId$ = new Subject<string | null>();

        TestBed.configureTestingModule({
            imports: [ChatShellComponent],
            providers: [
                { provide: GeneralChatSessionService, useValue: { username$: of(username), isJoined$: of(isJoined) } },
                { provide: ActiveGameRoomService, useValue: { roomId$, isInGame$: of(isInGame) } },
                provideTranslateService(),
            ],
        })
            .overrideComponent(ChatShellComponent, {
                remove: { imports: [ChatBoxComponent] },
                add: { imports: [MockChatBoxComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(ChatShellComponent);
        fixture.detectChanges();
        roomId$.next(partyRoomId);
        fixture.detectChanges();
    }

    function toggle(): void {
        const tab: HTMLButtonElement = fixture.nativeElement.querySelector('.chat-tab');
        tab.click();
        fixture.detectChanges();
    }

    function isHidden(el: Element | null): boolean {
        return el === null || getComputedStyle(el).display === 'none';
    }

    function isPanelOpen(): boolean {
        return fixture.nativeElement.querySelector('.chat-drawer')?.classList.contains('open') ?? false;
    }

    it('should render nothing when there is no authenticated username', () => {
        setup(null, false, null, false);
        expect(fixture.nativeElement.querySelector('.chat-shell')).toBeNull();
    });

    it('should render collapsed (panel not open) by default so it never covers page content', () => {
        setup('Alice', true, 'ROOM1', false);

        expect(fixture.nativeElement.querySelector('.chat-tab')).not.toBeNull();
        expect(isPanelOpen()).toBeFalse();
    });

    it('should open the panel when the tab is clicked, and close it again on a second click', () => {
        setup('Alice', true, null, false);

        toggle();
        expect(isPanelOpen()).toBeTrue();

        toggle();
        expect(isPanelOpen()).toBeFalse();
    });

    it('should place the tab as the leading (leftmost) element of the sliding drawer, ahead of the panel', () => {
        setup('Alice', true, null, false);

        const drawer: Element = fixture.nativeElement.querySelector('.chat-drawer');
        const tab = drawer.querySelector('.chat-tab');
        const panel = drawer.querySelector('.chat-panel');

        expect(tab?.nextElementSibling).toBe(panel as Element);
    });

    it('should show the chat icon when collapsed and an arrow-to-collapse icon when expanded', () => {
        setup('Alice', true, null, false);

        const tabIcon = () => fixture.nativeElement.querySelector('.chat-tab mat-icon').textContent.trim();
        expect(tabIcon()).toBe('forum');

        toggle();
        expect(tabIcon()).toBe('chevron_right');
    });

    it('should keep the tab visible in both the collapsed and expanded states', () => {
        setup('Alice', true, null, false);

        expect(isHidden(fixture.nativeElement.querySelector('.chat-tab'))).toBeFalse();

        toggle();
        expect(isHidden(fixture.nativeElement.querySelector('.chat-tab'))).toBeFalse();
    });

    it('should keep the chatbox instances mounted even while the panel is collapsed', () => {
        setup('Alice', true, 'ROOM1', false);

        expect(fixture.nativeElement.querySelector('.general-chat')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.party-chat')).not.toBeNull();
    });

    it('should hide the journal tab entirely on the general chatbox', () => {
        setup('Alice', true, null, false);
        toggle();

        const general: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['general-chat']).componentInstance;
        expect(general.showJournal).toBeFalse();
    });

    it('should show only the general chat, with no channel tabs, when not in a party', () => {
        setup('Alice', true, null, false);
        toggle();

        expect(fixture.nativeElement.querySelectorAll('.channel-tab').length).toBe(0);
        expect(isHidden(fixture.nativeElement.querySelector('.general-chat')?.closest('.channel-view'))).toBeFalse();
    });

    it('should show channel tabs, with general active by default, when in a party', () => {
        setup('Alice', true, 'ROOM1', false);
        toggle();

        expect(fixture.nativeElement.querySelector('.channel-tabs')).not.toBeNull();
        expect(isHidden(fixture.nativeElement.querySelector('.general-chat')?.closest('.channel-view'))).toBeFalse();
        expect(isHidden(fixture.nativeElement.querySelector('.party-chat')?.closest('.channel-view'))).toBeTrue();
    });

    it('should switch the visible channel when a tab is clicked, without destroying the other channel', () => {
        setup('Alice', true, 'ROOM1', false);
        toggle();

        const partyTab: HTMLButtonElement = fixture.nativeElement.querySelector('.channel-tab.party-tab');
        partyTab.click();
        fixture.detectChanges();

        expect(isHidden(fixture.nativeElement.querySelector('.general-chat')?.closest('.channel-view'))).toBeTrue();
        expect(isHidden(fixture.nativeElement.querySelector('.party-chat')?.closest('.channel-view'))).toBeFalse();
        // Both chatbox instances are still present in the DOM (not recreated), so neither loses state.
        expect(fixture.nativeElement.querySelector('.general-chat')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.party-chat')).not.toBeNull();

        const generalTab: HTMLButtonElement = fixture.nativeElement.querySelector('.channel-tab.general-tab');
        generalTab.click();
        fixture.detectChanges();

        expect(isHidden(fixture.nativeElement.querySelector('.general-chat')?.closest('.channel-view'))).toBeFalse();
        expect(isHidden(fixture.nativeElement.querySelector('.party-chat')?.closest('.channel-view'))).toBeTrue();
    });

    it('should fall back to the general channel when the party room disappears while it was active', () => {
        setup('Alice', true, 'ROOM1', false);
        toggle();

        fixture.nativeElement.querySelector('.channel-tab.party-tab').click();
        fixture.detectChanges();
        expect(isHidden(fixture.nativeElement.querySelector('.party-chat')?.closest('.channel-view'))).toBeFalse();

        roomId$.next(null);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelectorAll('.channel-tab').length).toBe(0);
        expect(isHidden(fixture.nativeElement.querySelector('.general-chat')?.closest('.channel-view'))).toBeFalse();
    });

    it('should pass the authenticated username to the general chatbox', () => {
        setup('Alice', true, null, false);
        toggle();

        const general: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['general-chat']).componentInstance;
        expect(general.playerName).toBe('Alice');
        expect(general.roomId).toBe(GENERAL_CHANNEL_ID);
    });

    it('should disable the general chatbox until the join is confirmed', () => {
        setup('Alice', false, null, false);
        toggle();

        const general: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['general-chat']).componentInstance;
        expect(general.disabled).toBeTrue();
    });

    it('should enable the general chatbox once joined', () => {
        setup('Alice', true, null, false);
        toggle();

        const general: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['general-chat']).componentInstance;
        expect(general.disabled).toBeFalse();
    });

    it('should mark the party chatbox journal active only while in an active game', () => {
        setup('Alice', true, 'ROOM1', true);
        toggle();

        const party: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['party-chat']).componentInstance;
        expect(party.isJournalActive).toBeTrue();
        expect(party.roomId).toBe('ROOM1');
    });

    it('should mark the party chatbox journal inactive while in the waiting room', () => {
        setup('Alice', true, 'ROOM1', false);
        toggle();

        const party: MockChatBoxComponent = fixture.debugElement.query((debugEl) => debugEl.classes['party-chat']).componentInstance;
        expect(party.isJournalActive).toBeFalse();
    });
});
