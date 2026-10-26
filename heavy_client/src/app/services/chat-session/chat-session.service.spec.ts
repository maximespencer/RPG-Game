import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { TestBed } from '@angular/core/testing';
import { ChatAction, ChatChannel } from '@app/interfaces/chat/chat-state';
import { ActiveGameRoomService } from '@app/services/active-game-room/active-game-room.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { GeneralChatSessionService } from '@app/services/general-chat-session/general-chat-session.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { DELETED_SENDER_NAME, GENERAL_CHANNEL_ID } from '@common/constants/consts';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject, Subject } from 'rxjs';
import { ChatSessionService } from './chat-session.service';

describe('ChatSessionService', () => {
    const user: UserProfile = {
        id: 'alice',
        username: 'Alice',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };
    let auth$: BehaviorSubject<UserProfile | null>;
    let room$: BehaviorSubject<string | null>;
    let joined$: BehaviorSubject<boolean>;
    let lost$: Subject<void>;
    let deleted$: Subject<string>;
    let recolored$: Subject<{ userId: string; nameColor: string | null }>;
    let messages: Map<string, Subject<ChatMessage>>;
    let socket: jasmine.SpyObj<ChatboxSocketService>;
    let service: ChatSessionService;

    function channelMessages(roomId: string): Subject<ChatMessage> {
        if (!messages.has(roomId)) messages.set(roomId, new Subject());
        return messages.get(roomId) as Subject<ChatMessage>;
    }
    function edit(channel: ChatChannel, text: string, type: 'draft' | 'send' = 'draft'): ChatAction {
        return { type, channel, text, version: service.state$.value[channel].version };
    }

    beforeEach(() => {
        sessionStorage.clear();
        auth$ = new BehaviorSubject<UserProfile | null>(null);
        room$ = new BehaviorSubject<string | null>(null);
        joined$ = new BehaviorSubject(false);
        lost$ = new Subject();
        deleted$ = new Subject();
        recolored$ = new Subject();
        messages = new Map();
        socket = jasmine.createSpyObj('ChatboxSocketService', [
            'onMessage',
            'sendMessage',
            'onPartyAccessLost',
            'onSenderDeleted',
            'onSenderNameColorChanged',
            'notifyNameColorChanged',
        ]);
        socket.onMessage.and.callFake((id) => channelMessages(id).asObservable());
        socket.onPartyAccessLost.and.returnValue(lost$);
        socket.onSenderDeleted.and.returnValue(deleted$);
        socket.onSenderNameColorChanged.and.returnValue(recolored$);
        TestBed.configureTestingModule({
            providers: [
                { provide: AuthStateService, useValue: { currentUser$: auth$ } },
                { provide: ActiveGameRoomService, useValue: { roomId$: room$ } },
                { provide: GeneralChatSessionService, useValue: { isJoined$: joined$ } },
                { provide: ChatboxSocketService, useValue: socket },
                {
                    provide: SupabaseService,
                    useValue: {
                        getProfileAvatarUrl: (profile: UserProfile) =>
                            profile.customAvatarPath ? `https://cdn/${profile.customAvatarPath}` : profile.avatar,
                    },
                },
            ],
        });
        service = TestBed.inject(ChatSessionService);
    });

    afterEach(() => sessionStorage.clear());

    it('does not open message subscriptions before authentication', () => {
        expect(socket.onMessage).not.toHaveBeenCalled();
        auth$.next(user);
        expect(socket.onMessage).toHaveBeenCalledOnceWith(GENERAL_CHANNEL_ID);
    });

    it('receives without a mounted chat component and does not duplicate subscriptions on auth refresh', () => {
        auth$.next(user);
        auth$.next({ ...user });
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Bob', content: 'Bonjour', time: '12:00:00' });
        expect(service.state$.value.general.messages.length).toBe(1);
        expect(socket.onMessage).toHaveBeenCalledTimes(1);
    });

    it('preserves both drafts, messages and selection during wait/game/stats in the same room', () => {
        auth$.next(user);
        room$.next('ROOM1');
        service.dispatch(edit('general', 'Général'));
        service.dispatch(edit('party', 'Partie'));
        service.dispatch({ type: 'select', channel: 'party', version: service.state$.value.party.version });
        channelMessages('ROOM1').next({ sender: 'Bob', content: 'Salut', time: '12:00:00' });
        const state = service.state$.value;
        room$.next('ROOM1');
        expect(service.state$.value).toBe(state);
        expect(state.general.draft).toBe('Général');
        expect(state.party.draft).toBe('Partie');
        expect(state.activeChannel).toBe('party');
        expect(state.party.messages.length).toBe(1);
    });

    it('clears the party on exit, rejects stale commands and falls back to General', () => {
        auth$.next(user);
        room$.next('ROOM1');
        service.dispatch(edit('general', 'Conserver'));
        const stale = edit('party', 'Ancienne partie', 'send');
        service.dispatch(edit('party', 'Effacer'));
        channelMessages('ROOM1').next({ sender: 'Bob', content: 'Salut', time: '12:00:00' });
        room$.next(null);
        expect(service.state$.value.party.draft).toBe('');
        expect(service.state$.value.party.messages).toEqual([]);
        expect(service.state$.value.activeChannel).toBe('general');
        expect(sessionStorage.getItem('chat-ROOM1')).toBeNull();
        expect(channelMessages('ROOM1').observed).toBeFalse();
        room$.next('ROOM1');
        service.dispatch(stale);
        expect(socket.sendMessage).not.toHaveBeenCalled();
        expect(service.state$.value.general.draft).toBe('Conserver');
    });

    it('revokes the party immediately on kick/termination before navigation', () => {
        auth$.next(user);
        room$.next('ROOM1');
        lost$.next();
        expect(service.state$.value.partyRoomId).toBeNull();
        expect(channelMessages('ROOM1').observed).toBeFalse();
    });

    it('sends through the existing owner and appends only the server echo', () => {
        auth$.next(user);
        service.dispatch(edit('general', 'Bonjour', 'send'));
        expect(socket.sendMessage).not.toHaveBeenCalled();
        joined$.next(true);
        service.dispatch(edit('general', ' Bonjour ', 'send'));
        expect(socket.sendMessage).toHaveBeenCalledOnceWith(GENERAL_CHANNEL_ID, jasmine.objectContaining({ sender: 'Alice', content: 'Bonjour' }));
        expect(service.state$.value.general.messages).toEqual([]);
        expect(service.state$.value.general.draft).toBe('');
    });

    it('uses the existing character name for party messages', () => {
        auth$.next(user);
        sessionStorage.setItem('playerName', 'Astronaute');
        room$.next('ROOM1');
        service.dispatch(edit('party', 'Salut', 'send'));
        expect(socket.sendMessage).toHaveBeenCalledWith('ROOM1', jasmine.objectContaining({ sender: 'Astronaute' }));
    });

    it('sends the account avatar with each message (3.4.1.3)', () => {
        auth$.next({ ...user, customAvatarPath: 'alice/photo.png' });
        joined$.next(true);

        service.dispatch(edit('general', 'Salut', 'send'));

        expect(socket.sendMessage).toHaveBeenCalledWith(
            GENERAL_CHANNEL_ID,
            jasmine.objectContaining({ senderAvatar: 'https://cdn/alice/photo.png' }),
        );
    });

    it('renames a deleted account in every channel, including stored history (3.3.1.13)', () => {
        auth$.next(user);
        room$.next('ROOM1');
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Bob', content: 'a', time: 't', senderId: 'bob', senderAvatar: 'x.webp' });
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Carl', content: 'b', time: 't', senderId: 'carl' });
        channelMessages('ROOM1').next({ sender: 'Bob', content: 'c', time: 't', senderId: 'bob' });

        deleted$.next('bob');

        const general = service.state$.value.general.messages;
        expect(general[0]).toEqual(jasmine.objectContaining({ sender: DELETED_SENDER_NAME, senderAvatar: null, content: 'a' }));
        expect(general[1].sender).toBe('Carl');
        expect(service.state$.value.party.messages[0].sender).toBe(DELETED_SENDER_NAME);
        expect(JSON.parse(sessionStorage.getItem(`chat-${GENERAL_CHANNEL_ID}`) as string)[0].sender).toBe(DELETED_SENDER_NAME);
    });

    it("repaints an account's past messages with its new username effect, including stored history", () => {
        auth$.next(user);
        room$.next('ROOM1');
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Bob', content: 'a', time: 't', senderId: 'bob', senderNameColor: 'name-color-gold' });
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Carl', content: 'b', time: 't', senderId: 'carl', senderNameColor: 'name-color-gold' });
        channelMessages('ROOM1').next({ sender: 'Bob', content: 'c', time: 't', senderId: 'bob' });

        recolored$.next({ userId: 'bob', nameColor: 'name-color-mint' });

        const general = service.state$.value.general.messages;
        expect(general[0]).toEqual(jasmine.objectContaining({ sender: 'Bob', content: 'a', senderNameColor: 'name-color-mint' }));
        expect(general[1].senderNameColor).toBe('name-color-gold');
        expect(service.state$.value.party.messages[0].senderNameColor).toBe('name-color-mint');
        expect(JSON.parse(sessionStorage.getItem(`chat-${GENERAL_CHANNEL_ID}`) as string)[0].senderNameColor).toBe('name-color-mint');
    });

    it('asks for its past messages to be repainted only when its own username effect changes', () => {
        auth$.next({ ...user, nameColor: 'name-color-gold' });
        auth$.next({ ...user, nameColor: 'name-color-gold', username: 'Alicia' });
        expect(socket.notifyNameColorChanged).not.toHaveBeenCalled();

        auth$.next({ ...user, nameColor: 'name-color-mint' });
        auth$.next({ ...user, nameColor: null });
        expect(socket.notifyNameColorChanged).toHaveBeenCalledTimes(2);

        auth$.next({ ...user, id: 'bob', nameColor: 'name-color-pink' });
        expect(socket.notifyNameColorChanged).toHaveBeenCalledTimes(2);
    });

    it('clears account data, drafts and subscriptions on logout or account replacement', () => {
        auth$.next(user);
        joined$.next(true);
        service.dispatch(edit('general', 'Secret'));
        const stale = edit('general', 'Ancien compte', 'send');
        channelMessages(GENERAL_CHANNEL_ID).next({ sender: 'Alice', content: 'Privé', time: '12:00:00' });
        auth$.next(null);
        expect(channelMessages(GENERAL_CHANNEL_ID).observed).toBeFalse();
        expect(service.state$.value.username).toBeNull();
        expect(sessionStorage.getItem(`chat-${GENERAL_CHANNEL_ID}`)).toBeNull();
        auth$.next({ ...user, id: 'bob', username: 'Bob' });
        service.dispatch(stale);
        expect(socket.sendMessage).not.toHaveBeenCalled();
        expect(service.state$.value.general.draft).toBe('');
        expect(service.state$.value.general.messages).toEqual([]);
    });

    it('applies the current route after delayed authentication restoration', () => {
        room$.next('ROOM1');
        auth$.next(user);
        expect(service.state$.value.partyRoomId).toBe('ROOM1');
    });
});
