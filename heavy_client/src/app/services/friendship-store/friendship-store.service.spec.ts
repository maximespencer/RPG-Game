/* eslint-disable max-lines */
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { FRIEND_SEARCH_DEBOUNCE_MS, FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { FriendshipsApiService } from '@app/services/friendships-api/friendships-api.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { FriendsChangedPayload, FriendsSnapshot } from '@common/interfaces/friends/friends.interface';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';

describe('FriendshipStoreService', () => {
    const emptySnapshot: FriendsSnapshot = { friends: [], incomingRequests: [], outgoingRequests: [] };
    const user: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };

    let store: FriendshipStoreService;
    let currentUser$: BehaviorSubject<UserProfile | null>;
    let friendshipChanges$: Subject<FriendsChangedPayload>;
    let reconnected$: Subject<void>;
    let api: jasmine.SpyObj<FriendshipsApiService>;
    let supabase: jasmine.SpyObj<SupabaseService>;
    let profileChanged: () => void;
    let realtimeSubscribed: () => void;
    let stopRealtime: jasmine.Spy;

    beforeEach(() => {
        currentUser$ = new BehaviorSubject<UserProfile | null>(null);
        friendshipChanges$ = new Subject();
        reconnected$ = new Subject();
        stopRealtime = jasmine.createSpy('stopRealtime');
        api = jasmine.createSpyObj('FriendshipsApiService', [
            'getSnapshot',
            'search',
            'sendRequest',
            'acceptRequest',
            'rejectRequest',
            'cancelRequest',
            'removeFriend',
            'getBlockedUsers',
            'blockUser',
            'unblockUser',
        ]);
        api.getBlockedUsers.and.returnValue(of([]));
        api.blockUser.and.returnValue(of(undefined));
        api.unblockUser.and.returnValue(of(undefined));
        api.getSnapshot.and.returnValue(of(emptySnapshot));
        api.search.and.returnValue(of([]));
        api.sendRequest.and.returnValue(
            of({ id: 'request-1', profile: { id: 'target-id', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true }, createdAt: '' }),
        );
        api.acceptRequest.and.returnValue(of({ id: 'target-id', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true }));
        api.rejectRequest.and.returnValue(of(undefined));
        api.cancelRequest.and.returnValue(of(undefined));
        api.removeFriend.and.returnValue(of(undefined));
        supabase = jasmine.createSpyObj('SupabaseService', ['watchProfileChanges']);
        supabase.watchProfileChanges.and.callFake((onChange, onSubscribed) => {
            profileChanged = onChange;
            realtimeSubscribed = onSubscribed;
            return stopRealtime;
        });

        TestBed.configureTestingModule({
            providers: [
                FriendshipStoreService,
                { provide: AuthStateService, useValue: { currentUser$ } },
                { provide: FriendshipsApiService, useValue: api },
                { provide: SocketClientService, useValue: { onObservable: () => friendshipChanges$.asObservable() } },
                { provide: SessionPresenceService, useValue: { reconnected$: reconnected$.asObservable() } },
                { provide: SupabaseService, useValue: supabase },
            ],
        });
        store = TestBed.inject(FriendshipStoreService);
    });

    it('prevents duplicate cancellations and refreshes the snapshot after success', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        const response = new Subject<void>();
        api.cancelRequest.and.returnValue(response);
        api.getSnapshot.calls.reset();

        void store.cancelRequest('request-1');
        void store.cancelRequest('request-1');
        expect(api.cancelRequest).toHaveBeenCalledTimes(1);
        expect(store.isMutationPending('cancel', 'request-1')).toBeTrue();
        response.next();
        response.complete();
        tick();
        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        expect(store.isMutationPending('cancel', 'request-1')).toBeFalse();
    }));

    it('reconciles a cancellation that raced with acceptance and shows the error', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();
        api.cancelRequest.and.returnValue(throwError(() => new HttpErrorResponse({ status: HttpStatusCode.NotFound })));
        void store.cancelRequest('request-1');
        tick();
        expect(store.mutationErrorKey()).toBe('friends.errors.actionFailed');
        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        expect(store.isMutationPending('cancel', 'request-1')).toBeFalse();
    }));

    it('refreshes incoming requests and the badge after cancellation on another account', fakeAsync(() => {
        api.getSnapshot.and.returnValue(of({ ...emptySnapshot, incomingRequests: [{ id: 'request-1', profile: {} as never, createdAt: '' }] }));
        currentUser$.next(user);
        tick();
        expect(store.pendingIncomingCount()).toBe(1);
        api.getSnapshot.and.returnValue(of(emptySnapshot));
        friendshipChanges$.next({ kind: 'requestCancelled', requestId: 'request-1' });
        tick();
        expect(store.pendingIncomingCount()).toBe(0);
        expect(store.changeNoticeKey()).toBe('friends.notices.requestCancelled');
        expect(store.toastNotifications()).toEqual([]);
    }));

    it('loads once when a confirmed authenticated lifecycle starts and exposes the pending count', fakeAsync(() => {
        const snapshot = {
            ...emptySnapshot,
            incomingRequests: [{ id: 'request-1', profile: {} as never, createdAt: '2026-10-18T15:00:00Z' }],
        };
        api.getSnapshot.and.returnValue(of(snapshot));

        currentUser$.next(user);
        tick();
        currentUser$.next({ ...user, username: 'Renamed' });
        tick();

        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        expect(store.snapshot()).toBe(snapshot);
        expect(store.pendingIncomingCount()).toBe(1);
    }));

    it('keeps an initial failure visible and retryable', fakeAsync(() => {
        api.getSnapshot.and.returnValue(throwError(() => new Error('offline')));
        currentUser$.next(user);
        tick();

        expect(store.snapshot()).toBeNull();
        expect(store.snapshotError()).toBeTrue();

        api.getSnapshot.and.returnValue(of(emptySnapshot));
        store.retrySnapshot();
        tick();
        expect(store.snapshot()).toBe(emptySnapshot);
        expect(store.snapshotError()).toBeFalse();
    }));

    it('refreshes after socket invalidation and authenticated reconnection', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();

        friendshipChanges$.next({ kind: 'requestReceived', requestId: 'request-1' });
        tick();
        reconnected$.next();
        tick();

        expect(api.getSnapshot).toHaveBeenCalledTimes(2);
        expect(store.changeNoticeKey()).toBe('friends.notices.requestReceived');
    }));

    it('refreshes presence changes without showing a relationship notice', fakeAsync(() => {
        const offlineFriend = { id: 'friend-1', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: false };
        const onlineFriend = { ...offlineFriend, isOnline: true };
        api.getSnapshot.and.returnValue(of({ ...emptySnapshot, friends: [offlineFriend] }));
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();
        api.getSnapshot.and.returnValue(of({ ...emptySnapshot, friends: [onlineFriend] }));

        friendshipChanges$.next({ kind: 'presenceChanged' });
        tick();

        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        expect(store.changeNoticeKey()).toBeNull();
        expect(store.toastNotifications()).toEqual([jasmine.objectContaining({ kind: 'friendOnline', username: 'Alice' })]);
    }));

    it('includes the rejecting username in the change notice parameters', fakeAsync(() => {
        const outgoingRequest = {
            id: 'request-1',
            profile: { id: 'alice-id', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true },
            createdAt: '2026-10-18T15:00:00Z',
        };
        api.getSnapshot.and.returnValue(of({ ...emptySnapshot, outgoingRequests: [outgoingRequest] }));
        currentUser$.next(user);
        tick();
        api.getSnapshot.and.returnValue(of(emptySnapshot));

        friendshipChanges$.next({ kind: 'requestRejected', requestId: outgoingRequest.id });
        tick();

        expect(store.changeNoticeKey()).toBe('friends.notices.requestRejectedBy');
        expect(store.changeNoticeParams()).toEqual({ username: 'Alice' });
    }));

    it('queues the requester username from an incoming request event until dismissed', fakeAsync(() => {
        const incomingRequest = {
            id: 'request-1',
            profile: { id: 'sender-id', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true },
            createdAt: '2026-10-18T15:00:00Z',
        };
        api.getSnapshot.and.returnValue(of({ ...emptySnapshot, incomingRequests: [incomingRequest] }));
        currentUser$.next(user);
        tick();

        friendshipChanges$.next({ kind: 'requestReceived', requestId: incomingRequest.id });
        tick();

        expect(store.toastNotifications()).toEqual([{ kind: 'requestReceived', id: incomingRequest.id, username: 'Alice' }]);

        store.dismissToastNotification(incomingRequest.id);
        expect(store.toastNotifications()).toEqual([]);
    }));

    it('clears private state and active subscriptions on logout', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        expect(supabase.watchProfileChanges).toHaveBeenCalled();

        currentUser$.next(null);
        tick();

        expect(stopRealtime).toHaveBeenCalled();
        expect(store.snapshot()).toBeNull();
        expect(store.searchResults()).toEqual([]);
        expect(store.searchActive()).toBeFalse();
    }));

    it('refreshes the snapshot when a profile changes, even with no active search', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();

        profileChanged();
        tick();

        expect(api.getSnapshot).toHaveBeenCalled();
    }));

    it('debounces searches and ignores an obsolete response', fakeAsync(() => {
        const oldResponse = new Subject<never[]>();
        const newResult = { id: 'new-id', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true, pendingRelationship: 'none' } as const;
        const newResponse = new Subject<(typeof newResult)[]>();
        api.search.and.callFake((term) => (term === 'al' ? oldResponse : newResponse) as unknown as Observable<never[]>);
        currentUser$.next(user);
        tick();
        store.activateSearch();

        store.setSearchTerm('al');
        tick(FRIEND_SEARCH_DEBOUNCE_MS);
        store.setSearchTerm('ali');
        tick(FRIEND_SEARCH_DEBOUNCE_MS);
        newResponse.next([newResult]);
        newResponse.complete();
        tick();
        oldResponse.next([]);
        oldResponse.complete();
        tick();

        expect(api.search).toHaveBeenCalledWith('al');
        expect(api.search).toHaveBeenCalledWith('ali');
        expect(store.searchResults()).toEqual([newResult]);
    }));

    it('reruns the authoritative search on profile changes and Realtime reconnection', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        store.setSearchTerm('alice');
        store.activateSearch();
        tick();
        api.search.calls.reset();

        profileChanged();
        tick();
        realtimeSubscribed();
        realtimeSubscribed();
        tick();

        expect(api.search).toHaveBeenCalledTimes(2);
        expect(api.search).toHaveBeenCalledWith('alice');
    }));

    describe('background search refresh', () => {
        const result = { id: 'max-id', username: 'Max', avatar: AvatarEnum.Avatar1, isOnline: true, pendingRelationship: 'none' } as const;
        let refresh: Subject<never[]>;

        beforeEach(fakeAsync(() => {
            api.search.and.returnValue(of([result]) as unknown as Observable<never[]>);
            currentUser$.next(user);
            tick();
            store.setSearchTerm('max');
            store.activateSearch();
            tick();
            refresh = new Subject<never[]>();
            api.search.and.returnValue(refresh);
        }));

        it('keeps the results visible while it runs, then updates them', fakeAsync(() => {
            profileChanged();

            expect(store.searchLoading()).toBeFalse();
            expect(store.searchResults()).toEqual([result as never]);

            refresh.next([{ ...result, username: 'Maxime' } as never]);
            refresh.complete();
            tick();
            expect(store.searchResults()[0].username).toBe('Maxime');
        }));

        it('keeps the results visible when it fails', fakeAsync(() => {
            profileChanged();
            refresh.error(new Error('offline'));
            tick();

            expect(store.searchError()).toBeFalse();
            expect(store.searchResults()).toEqual([result as never]);
        }));

        it('still reports an error when it replaces a search the user is waiting for', fakeAsync(() => {
            store.setSearchTerm('maxi');
            profileChanged();
            expect(store.searchLoading()).toBeTrue();

            refresh.error(new Error('offline'));
            tick(FRIEND_SEARCH_DEBOUNCE_MS);

            expect(store.searchLoading()).toBeFalse();
            expect(store.searchError()).toBeTrue();
        }));
    });

    it('prevents duplicate mutation clicks and refreshes after success', fakeAsync(() => {
        const mutation = new Subject<never>();
        api.sendRequest.and.returnValue(mutation);
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();

        void store.sendRequest('target-id');
        void store.sendRequest('target-id');
        expect(api.sendRequest).toHaveBeenCalledTimes(1);
        expect(store.isMutationPending('send', 'target-id')).toBeTrue();

        mutation.next({} as never);
        mutation.complete();
        tick();
        expect(store.isMutationPending('send', 'target-id')).toBeFalse();
        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
    }));
    it('refreshes friendship state after blocking and reloads the blocked list after unblocking', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        void store.loadBlockedUsers();
        tick();
        api.getSnapshot.calls.reset();
        void store.blockUser('target-id');
        tick();
        expect(api.blockUser).toHaveBeenCalledWith('target-id');
        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        void store.unblockUser('target-id');
        tick();
        expect(api.unblockUser).toHaveBeenCalledWith('target-id');
        expect(api.sendRequest).not.toHaveBeenCalled();
    }));

    it('ignores an old blocked-list response after logout', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        const response = new Subject<import('@common/interfaces/friends/friends.interface').FriendProfileSummary[]>();
        api.getBlockedUsers.and.returnValue(response);
        void store.loadBlockedUsers();
        currentUser$.next(null);
        response.next([{ id: 'target', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: false }]);
        response.complete();
        tick();
        expect(store.blockedUsers()).toEqual([]);
        expect(store.blocksLoading()).toBeFalse();
    }));
    it('silently refreshes when another user blocks or unblocks the account', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        api.getSnapshot.calls.reset();
        friendshipChanges$.next({ kind: 'blockingChanged', silent: true });
        tick();
        expect(api.getSnapshot).toHaveBeenCalledTimes(1);
        expect(store.changeNoticeKey()).toBeNull();
    }));

    it('keeps the blocking confirmation notice for the user performing the action', fakeAsync(() => {
        currentUser$.next(user);
        tick();
        friendshipChanges$.next({ kind: 'blockingChanged', silent: false });
        tick();
        expect(store.changeNoticeKey()).toBe('friends.notices.blockingChanged');
    }));

});
