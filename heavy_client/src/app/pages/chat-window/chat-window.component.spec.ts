import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatState, ChatWindowSnapshot, emptyChannel, emptyChatState } from '@app/interfaces/chat/chat-state';
import { ElectronChatBridgeService } from '@app/services/chat-window/electron-chat-bridge.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { ChatWindowComponent } from './chat-window.component';

describe('ChatWindowComponent', () => {
    let fixture: ComponentFixture<ChatWindowComponent>;
    let bridge: jasmine.SpyObj<ElectronChatBridgeService>;
    let snapshot: (value: ChatWindowSnapshot) => void;
    let state: ChatState;
    const preferences = { language: LanguageEnum.French, theme: ThemeEnum.Dark };

    beforeEach(async () => {
        state = { ...emptyChatState(), username: 'Alice', generalJoined: true };
        bridge = jasmine.createSpyObj('ElectronChatBridgeService', ['onSnapshot', 'onBeforeClose', 'ready', 'command']);
        bridge.onSnapshot.and.callFake((callback) => {
            snapshot = callback;
            return () => undefined;
        });
        bridge.onBeforeClose.and.returnValue(() => undefined);
        await TestBed.configureTestingModule({
            imports: [ChatWindowComponent],
            providers: [provideTranslateService({ lang: LanguageEnum.French }), { provide: ElectronChatBridgeService, useValue: bridge }],
        }).compileComponents();
        fixture = TestBed.createComponent(ChatWindowComponent);
        snapshot({ state, preferences });
        fixture.detectChanges();
        await fixture.whenStable();
    });

    afterEach(() => document.documentElement.removeAttribute('data-theme'));

    it('shows and dismisses deletion alerts through the owner in a detached window', () => {
        snapshot({ state: { ...state, deletedChannels: [{ id: 'deleted', name: 'Friends' }] }, preferences });
        fixture.detectChanges();
        const modal = fixture.nativeElement.querySelector('app-alert-modal');
        expect(modal).not.toBeNull();
        modal.querySelector('button').click();
        fixture.detectChanges();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({ type: 'dismiss-deleted-channel', channelId: 'deleted' });
        expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeNull();
    });

    it('searches and creates channels from the detached interface', async () => {
        const search = fixture.nativeElement.querySelector('.channel-search input') as HTMLInputElement;
        search.value = 'Friends';
        search.dispatchEvent(new Event('input'));
        await fixture.whenStable();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({ type: 'manage', action: 'list', value: 'Friends' });

        const name = fixture.nativeElement.querySelector('.create-channel input') as HTMLInputElement;
        name.value = 'Friends';
        name.dispatchEvent(new Event('input'));
        await fixture.whenStable();
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.create-channel button').click();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({ type: 'manage', action: 'create', value: 'Friends' });
    });

    it('joins available channels and selects and sends messages in a custom channel', async () => {
        const id = 'user-channel:123';
        const channel = { id, name: 'Friends', createdBy: 'Alice', createdAt: '', isMember: false, isOwner: false };
        state = { ...state, userChannels: [channel] };
        snapshot({ state, preferences });
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.channel-row .icon-action').click();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({ type: 'manage', action: 'join', value: id });

        state = { ...state, userChannels: [{ ...channel, isMember: true, isOwner: true }], user: { [id]: emptyChannel() } };
        snapshot({ state, preferences });
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.channel-row .channel-item').click();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({ type: 'select', channel: id, version: state.user[id].version });
        fixture.detectChanges();
        const input = fixture.nativeElement.querySelector('.channel-view:not([hidden]) input') as HTMLInputElement;
        input.value = 'Hello';
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
        fixture.detectChanges();
        fixture.nativeElement.querySelector('.channel-view:not([hidden]) .send-button').click();
        expect(bridge.command.calls.mostRecent().args[0].action).toEqual({
            type: 'send',
            channel: id,
            version: state.user[id].version,
            text: 'Hello',
        });
        expect(fixture.nativeElement.querySelector('.icon-action.danger')).not.toBeNull();
    });
});
