import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { TestBed } from '@angular/core/testing';
import { ChatAction, ChatState, ChatWindowCommand, ChatWindowSnapshot, emptyChatState } from '@app/interfaces/chat/chat-state';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { BehaviorSubject } from 'rxjs';
import { ChatWindowMirrorService } from './chat-window-mirror.service';
import { ChatWindowService } from './chat-window.service';
import { ElectronChatBridgeService } from './electron-chat-bridge.service';

const preferences = { language: LanguageEnum.French, theme: ThemeEnum.Dark };

describe('ChatWindowService', () => {
    let state$: BehaviorSubject<ChatState>;
    let auth$: BehaviorSubject<{ theme: ThemeEnum } | null>;
    let bridge: jasmine.SpyObj<ElectronChatBridgeService>;
    let command: (value: ChatWindowCommand) => void;
    let mode: (detached: boolean) => void;
    let dispatch: jasmine.Spy;
    let channels: jasmine.SpyObj<ChatSessionService>;
    let service: ChatWindowService;

    beforeEach(() => {
        auth$ = new BehaviorSubject<{ theme: ThemeEnum } | null>({ theme: ThemeEnum.Dark });
        state$ = new BehaviorSubject<ChatState>({ ...emptyChatState(), username: 'Alice' });
        dispatch = jasmine.createSpy('dispatch');
        channels = jasmine.createSpyObj('ChatSessionService', [
            'listUserChannels', 'createUserChannel', 'joinUserChannel', 'leaveUserChannel', 'deleteUserChannel',
        ]);
        bridge = jasmine.createSpyObj('ElectronChatBridgeService', ['onMode', 'onCommand', 'publish', 'detach', 'attach'], { canDetach: true });
        bridge.onMode.and.callFake((callback) => {
            mode = callback;
            return jasmine.createSpy('removeMode');
        });
        bridge.onCommand.and.callFake((callback) => {
            command = callback;
            return jasmine.createSpy('removeCommand');
        });
        bridge.detach.and.resolveTo(true);
        TestBed.configureTestingModule({
            providers: [
                provideTranslateService({ lang: LanguageEnum.French }),
                { provide: AuthStateService, useValue: { currentUser$: auth$ } },
                { provide: ChatSessionService, useValue: { ...channels, state$, dispatch } },
                { provide: ElectronChatBridgeService, useValue: bridge },
            ],
        });
        service = TestBed.inject(ChatWindowService);
    });

    it('keeps the drawer integrated until the external renderer is ready, then restores it on close', async () => {
        expect(service.detached$.value).toBeFalse();
        await service.detach();
        expect(service.detached$.value).toBeFalse();
        mode(true);
        expect(service.detached$.value).toBeTrue();
        mode(false);
        expect(service.detached$.value).toBeFalse();
    });

    it('does not issue concurrent open requests', async () => {
        await Promise.all([service.detach(), service.detach()]);
        expect(bridge.detach).toHaveBeenCalledTimes(1);
    });

    it('keeps integrated chat usable after an open failure', async () => {
        bridge.detach.and.rejectWith(new Error('failed'));
        await service.detach();
        expect(service.detached$.value).toBeFalse();
        expect(service.error$.value).toBe('chat.windowError');
    });

    it('relays commands exactly once and acknowledges rejected or duplicate commands', () => {
        const action: ChatAction = { type: 'draft', channel: 'general', version: state$.value.general.version, text: 'Texte' };
        const envelope = { clientId: 'view1', sequence: 1, action };
        command(envelope);
        command(envelope);
        expect(dispatch).toHaveBeenCalledOnceWith(action);
        expect(bridge.publish).toHaveBeenCalledWith({ state: state$.value, preferences, acknowledged: { clientId: 'view1', sequence: 1 } });
    });

    it('routes channel management through the owner once and acknowledges each command', () => {
        const actions = ['list', 'create', 'join', 'leave', 'delete'] as const;
        const methods = ['listUserChannels', 'createUserChannel', 'joinUserChannel', 'leaveUserChannel', 'deleteUserChannel'] as const;
        actions.forEach((action, index) => {
            const envelope: ChatWindowCommand = { clientId: 'view1', sequence: index + 1, action: { type: 'manage', action, value: 'channel' } };
            command(envelope);
            command(envelope);
            expect(channels[methods[index]]).toHaveBeenCalledOnceWith('channel');
            expect(bridge.publish.calls.mostRecent().args[0].acknowledged).toEqual({ clientId: 'view1', sequence: index + 1 });
        });
        expect(dispatch).not.toHaveBeenCalled();
    });

    it('publishes context changes and an empty account on logout', () => {
        state$.next({ ...state$.value, partyRoomId: 'ROOM1' });
        expect(bridge.publish.calls.mostRecent().args[0].state.partyRoomId).toBe('ROOM1');
        state$.next(emptyChatState());
        expect(bridge.publish.calls.mostRecent().args[0].state.username).toBeNull();
    });

    it('publishes language and theme changes without exposing the account or changing chat state', () => {
        const state = state$.value;
        auth$.next({ theme: ThemeEnum.Light });
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation(LanguageEnum.English, {});
        translate.use(LanguageEnum.English);
        expect(bridge.publish.calls.mostRecent().args[0]).toEqual({
            state,
            acknowledged: undefined,
            preferences: { language: LanguageEnum.English, theme: ThemeEnum.Light },
        });
        expect(dispatch).not.toHaveBeenCalled();
        service.ngOnDestroy();
        bridge.publish.calls.reset();
        auth$.next({ theme: ThemeEnum.Dark });
        translate.use(LanguageEnum.French);
        state$.next(emptyChatState());
        expect(bridge.publish).not.toHaveBeenCalled();
    });

    it('reattaches only after earlier draft commands were processed', () => {
        command({
            clientId: 'view1',
            sequence: 1,
            action: { type: 'draft', channel: 'general', version: state$.value.general.version, text: 'Dernier caractère' },
        });
        command({ clientId: 'view1', sequence: 2, action: { type: 'attach' } });
        expect(dispatch).toHaveBeenCalledBefore(bridge.attach);
    });

    it('removes IPC listeners on destruction', () => {
        const removeMode = bridge.onMode.calls.mostRecent().returnValue as jasmine.Spy;
        const removeCommand = bridge.onCommand.calls.mostRecent().returnValue as jasmine.Spy;
        service.ngOnDestroy();
        expect(removeMode).toHaveBeenCalledTimes(1);
        expect(removeCommand).toHaveBeenCalledTimes(1);
    });
});

describe('ChatWindowMirrorService', () => {
    let bridge: jasmine.SpyObj<ElectronChatBridgeService>;
    let snapshot: (value: ChatWindowSnapshot) => void;
    let beforeClose: () => void;
    let service: ChatWindowMirrorService;
    let state: ChatState;

    beforeEach(() => {
        state = { ...emptyChatState(), username: 'Alice', generalJoined: true, partyRoomId: 'ROOM1' };
        bridge = jasmine.createSpyObj('ElectronChatBridgeService', ['onSnapshot', 'onBeforeClose', 'ready', 'command']);
        bridge.onSnapshot.and.callFake((callback) => {
            snapshot = callback;
            return jasmine.createSpy('unsubscribe');
        });
        bridge.onBeforeClose.and.callFake((callback) => {
            beforeClose = callback;
            return jasmine.createSpy('unsubscribe');
        });
        TestBed.configureTestingModule({
            providers: [
                provideTranslateService({ lang: LanguageEnum.French }),
                ChatWindowMirrorService,
                { provide: ElectronChatBridgeService, useValue: bridge },
            ],
        });
        service = TestBed.inject(ChatWindowMirrorService);
        snapshot({ preferences, state });
    });

    afterEach(() => document.documentElement.removeAttribute('data-theme'));

    function type(text: string): ChatWindowCommand {
        service.dispatch({ type: 'draft', channel: 'general', version: state.general.version, text });
        return bridge.command.calls.mostRecent().args[0];
    }

    it('works without an authentication or Socket.IO provider', () => {
        expect(bridge.ready).toHaveBeenCalledTimes(1);
        expect(service.state$.value.username).toBe('Alice');
    });

    it('applies preferences without account services or losing an unacknowledged draft', () => {
        type('Brouillon local');
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation(LanguageEnum.English, {});
        snapshot({ state, preferences: { language: LanguageEnum.English, theme: ThemeEnum.Light } });
        expect(translate.getCurrentLang()).toBe(LanguageEnum.English);
        expect(document.documentElement.getAttribute('data-theme')).toBe(ThemeEnum.Light);
        expect(service.state$.value.general.draft).toBe('Brouillon local');
        snapshot({ state, preferences });
        expect(translate.getCurrentLang()).toBe(LanguageEnum.French);
        expect(document.documentElement.getAttribute('data-theme')).toBe(ThemeEnum.Dark);
        expect(bridge.command).toHaveBeenCalledTimes(1);
    });

    it('relays channel management without replaying it as an optimistic message edit', () => {
        service.manageChannel({ action: 'create', value: 'Friends' });
        const command = bridge.command.calls.mostRecent().args[0];
        expect(command.action).toEqual({ type: 'manage', action: 'create', value: 'Friends' });
        type('Draft');
        snapshot({ preferences, state });
        expect(service.state$.value.general.draft).toBe('Draft');
        snapshot({ preferences, state, acknowledged: command });
        expect(service.state$.value.general.draft).toBe('Draft');
        expect(bridge.command).toHaveBeenCalledTimes(2);
    });

    it('never overwrites a newer keystroke with an older acknowledgement', () => {
        const first = type('Bon');
        const second = type('Bonjour');
        snapshot({ preferences, state: { ...state, general: { ...state.general, draft: 'Bon' } }, acknowledged: first });
        expect(service.state$.value.general.draft).toBe('Bonjour');
        snapshot({ preferences, state: { ...state, general: { ...state.general, draft: 'Bonjour' } }, acknowledged: second });
        expect(service.state$.value.general.draft).toBe('Bonjour');
    });

    it('preserves new typing after an earlier send clears the draft', () => {
        type('Bonjour');
        service.dispatch({ type: 'send', channel: 'general', version: state.general.version, text: 'Bonjour' });
        expect(service.state$.value.general.draft).toBe('');
        const sent = bridge.command.calls.mostRecent().args[0];
        type('Message suivant');
        snapshot({ preferences, state, acknowledged: sent });
        expect(service.state$.value.general.draft).toBe('Message suivant');
    });

    it('does not replay edits for a removed party or an ended account', () => {
        service.dispatch({ type: 'draft', channel: 'party', version: state.party.version, text: 'Partie' });
        snapshot({ preferences, state: { ...state, partyRoomId: null } });
        expect(service.state$.value.party.draft).toBe('');
        type('Compte');
        snapshot({ preferences, state: emptyChatState() });
        expect(service.state$.value.username).toBeNull();
        expect(service.state$.value.general.draft).toBe('');
    });

    it('queues native close behind the final edit, just like the Reintegrate button', () => {
        type('Dernière lettre');
        beforeClose();
        const commands = bridge.command.calls.allArgs().map(([value]) => value);
        expect(commands[0].action.type).toBe('draft');
        expect(commands[1].action.type).toBe('attach');
        expect(commands[1].sequence).toBe(commands[0].sequence + 1);
    });
});
