import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FRIEND_REQUEST_TOAST_DURATION_MS, FriendRequestToastComponent } from '@app/components/friend-request-toast/friend-request-toast.component';
import { FriendsToastNotification, FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

describe('FriendRequestToastComponent', () => {
    let fixture: ComponentFixture<FriendRequestToastComponent>;
    let notifications: ReturnType<typeof signal<readonly FriendsToastNotification[]>>;
    let dismissToastNotification: jasmine.Spy;

    beforeEach(async () => {
        notifications = signal<readonly FriendsToastNotification[]>([]);
        dismissToastNotification = jasmine.createSpy('dismissToastNotification').and.callFake((id: string) => {
            notifications.update((items) => items.filter((item) => item.id !== id));
        });

        await TestBed.configureTestingModule({
            imports: [FriendRequestToastComponent],
            providers: [
                {
                    provide: FriendshipStoreService,
                    useValue: { toastNotifications: notifications, dismissToastNotification },
                },
                provideTranslateService(),
            ],
        }).compileComponents();

        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', {
            friends: {
                notifications: {
                    requestReceived: '{{username}} sent you a friend request.',
                    friendOnline: '{{username}} is now online.',
                },
            },
        });
        translate.use('en');

        fixture = TestBed.createComponent(FriendRequestToastComponent);
        fixture.detectChanges();
    });

    it('renders no toast without an incoming request notification', () => {
        expect(fixture.nativeElement.querySelector('.friend-request-toast')).toBeNull();
    });

    it('displays the requester name without action controls', () => {
        notifications.set([{ kind: 'requestReceived', id: 'request-1', username: 'Alice' }]);
        fixture.detectChanges();

        const toast: HTMLElement = fixture.nativeElement.querySelector('.friend-request-toast');
        expect(toast.textContent).toContain('Alice');
        expect(toast.getAttribute('role')).toBe('status');
        expect(toast.querySelector('button')).toBeNull();
    });

    it('displays the friend name when they come online', () => {
        notifications.set([{ kind: 'friendOnline', id: 'online-1', username: 'Alice' }]);
        fixture.detectChanges();

        const toast: HTMLElement = fixture.nativeElement.querySelector('.friend-request-toast');
        expect(toast.textContent).toContain('Alice is now online.');
    });

    it('dismisses the toast automatically', fakeAsync(() => {
        notifications.set([{ kind: 'requestReceived', id: 'request-1', username: 'Alice' }]);
        fixture.detectChanges();

        tick(FRIEND_REQUEST_TOAST_DURATION_MS);

        expect(dismissToastNotification).toHaveBeenCalledWith('request-1');
    }));
});
