import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { FriendsSnapshot } from '@common/interfaces/friends/friends.interface';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { FriendsPageComponent } from './friends-page.component';

describe('FriendsPageComponent', () => {
    const friend = { id: 'friend-1', username: 'Alice', avatar: AvatarEnum.Avatar1, customAvatarPath: null, isOnline: true };
    const snapshot: FriendsSnapshot = {
        friends: [friend],
        incomingRequests: [{ id: 'request-1', profile: friend, createdAt: '2026-10-18T15:00:00Z' }],
        outgoingRequests: [],
    };
    let fixture: ComponentFixture<FriendsPageComponent>;
    let component: FriendsPageComponent;
    let store: {
        snapshot: ReturnType<typeof signal<FriendsSnapshot | null>>;
        snapshotLoading: ReturnType<typeof signal<boolean>>;
        snapshotError: ReturnType<typeof signal<boolean>>;
        pendingIncomingCount: ReturnType<typeof signal<number>>;
        mutationErrorKey: ReturnType<typeof signal<string | null>>;
        changeNoticeKey: ReturnType<typeof signal<string | null>>;
        changeNoticeParams: ReturnType<typeof signal<Record<string, string>>>;
        searchTerm: ReturnType<typeof signal<string>>;
        searchResults: ReturnType<typeof signal<import('@common/interfaces/friends/friends.interface').FriendSearchResult[]>>;
        searchLoading: ReturnType<typeof signal<boolean>>;
        searchError: ReturnType<typeof signal<boolean>>;
        activateSearch: jasmine.Spy;
        deactivateSearch: jasmine.Spy;
        clearMessages: jasmine.Spy;
        retrySnapshot: jasmine.Spy;
        setSearchTerm: jasmine.Spy;
        isMutationPending: jasmine.Spy;
        sendRequest: jasmine.Spy;
        acceptRequest: jasmine.Spy;
        rejectRequest: jasmine.Spy;
        cancelRequest: jasmine.Spy;
        removeFriend: jasmine.Spy;
        blockUser: jasmine.Spy;
        unblockUser: jasmine.Spy;
    };

    beforeEach(async () => {
        store = {
            snapshot: signal(snapshot),
            snapshotLoading: signal(false),
            snapshotError: signal(false),
            pendingIncomingCount: signal(1),
            mutationErrorKey: signal(null),
            changeNoticeKey: signal(null),
            changeNoticeParams: signal({}),
            searchTerm: signal(''),
            searchResults: signal([]),
            searchLoading: signal(false),
            searchError: signal(false),
            activateSearch: jasmine.createSpy('activateSearch'),
            deactivateSearch: jasmine.createSpy('deactivateSearch'),
            clearMessages: jasmine.createSpy('clearMessages'),
            retrySnapshot: jasmine.createSpy('retrySnapshot'),
            setSearchTerm: jasmine.createSpy('setSearchTerm'),
            isMutationPending: jasmine.createSpy('isMutationPending').and.returnValue(false),
            sendRequest: jasmine.createSpy('sendRequest'),
            acceptRequest: jasmine.createSpy('acceptRequest'),
            rejectRequest: jasmine.createSpy('rejectRequest'),
            cancelRequest: jasmine.createSpy('cancelRequest'),
            removeFriend: jasmine.createSpy('removeFriend').and.resolveTo(),
            blockUser: jasmine.createSpy('blockUser').and.resolveTo(),
            unblockUser: jasmine.createSpy('unblockUser').and.resolveTo(),
        };

        await TestBed.configureTestingModule({
            imports: [FriendsPageComponent],
            providers: [
                { provide: FriendshipStoreService, useValue: store },
                {
                    provide: SupabaseService,
                    useValue: { getAvatarPublicUrl: (path: string) => `https://avatars.test/${path}`, signOut: jasmine.createSpy() },
                },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(FriendsPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('renders the friend list with online state and a pending request badge', () => {
        expect(fixture.nativeElement.querySelector('.profile-details strong').textContent).toContain('Alice');
        expect(fixture.nativeElement.querySelector('.presence.online')).not.toBeNull();

        component.selectSection('requests');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.count-badge').textContent.trim()).toBe('1');
    });

    it('cancels outgoing requests and disables the action while pending', () => {
        store.snapshot.set({ ...snapshot, outgoingRequests: [{ id: 'outgoing-1', profile: friend, createdAt: '' }] });
        component.selectSection('requests');
        fixture.detectChanges();
        const button: HTMLButtonElement = fixture.nativeElement.querySelector('section[aria-labelledby="outgoing-title"] button');
        button.click();
        expect(store.cancelRequest).toHaveBeenCalledWith('outgoing-1');
        store.isMutationPending.and.callFake((kind: string) => kind === 'cancel');
        fixture.detectChanges();
        expect(button.disabled).toBeTrue();
    });

    it('activates authoritative search only while the search section is open', () => {
        component.selectSection('search');
        expect(store.activateSearch).toHaveBeenCalled();

        component.selectSection('friends');
        expect(store.deactivateSearch).toHaveBeenCalled();

        component.ngOnDestroy();
        expect(store.deactivateSearch).toHaveBeenCalledTimes(2);
    });

    it('forwards search input to the store', () => {
        const input = document.createElement('input');
        input.value = 'alice';
        component.onSearchInput({ target: input } as unknown as Event);

        expect(store.setSearchTerm).toHaveBeenCalledWith('alice');
    });

    it('requires confirmation before removing a friend', async () => {
        component.requestRemoval(friend);
        expect(component.friendToRemove).toBe(friend);

        await component.confirmRemoval();
        expect(store.removeFriend).toHaveBeenCalledWith(friend.id);
        expect(component.friendToRemove).toBeNull();
    });

    it('uses the public storage URL for a custom avatar', () => {
        expect(component.avatarUrl({ ...friend, customAvatarPath: 'friend-1/avatar.webp' })).toBe('https://avatars.test/friend-1/avatar.webp');
    });
    it('opens the three-dot menu with remove and block actions', async () => {
        const menuButton: HTMLButtonElement = fixture.nativeElement.querySelector('.more-actions');
        expect(menuButton).not.toBeNull();
        menuButton.click();
        fixture.detectChanges();
        await fixture.whenStable();
        const actions = Array.from(document.querySelectorAll('[mat-menu-item]')).map((item) => item.textContent?.trim());
        expect(actions).toContain('friends.remove');
        expect(actions).toContain('friends.block');
    });

    it('requires confirmation before blocking and never silently sends a friend request', async () => {
        component.userToBlock = friend;
        expect(store.blockUser).not.toHaveBeenCalled();
        await component.confirmBlock();
        expect(store.blockUser).toHaveBeenCalledWith(friend.id);
        expect(component.userToBlock).toBeNull();
        expect(store.sendRequest).not.toHaveBeenCalled();
    });
    it('uses the friend action menu for accepted friends found through search', async () => {
        store.searchTerm.set('Alice');
        store.searchResults.set([{ ...friend, isFriend: true, pendingRelationship: 'none' }]);
        component.selectSection('search');
        fixture.detectChanges();
        const card: HTMLElement = fixture.nativeElement.querySelector('.search-results .profile-card');
        expect(card.querySelector('.action.primary')).toBeNull();
        const menu: HTMLButtonElement = card.querySelector('.more-actions') as HTMLButtonElement;
        menu.click();
        fixture.detectChanges();
        await fixture.whenStable();
        const remove: HTMLButtonElement = document.querySelector('.friend-menu-remove') as HTMLButtonElement;
        remove.click();
        fixture.detectChanges();
        expect(component.friendToRemove?.id).toBe(friend.id);
        expect(store.sendRequest).not.toHaveBeenCalled();
    });

    it('offers only Unblock for a blocked user found through search', () => {
        store.searchTerm.set('Alice');
        store.searchResults.set([{ ...friend, isBlocked: true, pendingRelationship: 'none' }]);
        component.selectSection('search');
        fixture.detectChanges();
        const card: HTMLElement = fixture.nativeElement.querySelector('.search-results .profile-card');
        const buttons = card.querySelectorAll('button');
        expect(buttons.length).toBe(1);
        expect(buttons[0].textContent).toContain('friends.unblock');
        buttons[0].click();
        expect(store.unblockUser).toHaveBeenCalledWith(friend.id);
        expect(store.sendRequest).not.toHaveBeenCalled();
        expect(store.blockUser).not.toHaveBeenCalled();
    });

});
