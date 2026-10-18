import { Component, DestroyRef, effect } from '@angular/core';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { TranslatePipe } from '@ngx-translate/core';

export const FRIEND_REQUEST_TOAST_DURATION_MS = 3500;

@Component({
    selector: 'app-friend-request-toast',
    imports: [TranslatePipe],
    templateUrl: './friend-request-toast.component.html',
    styleUrl: './friend-request-toast.component.scss',
})
export class FriendRequestToastComponent {
    private dismissTimer?: ReturnType<typeof setTimeout>;

    constructor(
        readonly store: FriendshipStoreService,
        destroyRef: DestroyRef,
    ) {
        effect(() => {
            const notification = this.store.requestNotifications()[0];
            this.clearDismissTimer();
            if (notification) {
                this.dismissTimer = setTimeout(
                    () => this.store.dismissRequestNotification(notification.id),
                    FRIEND_REQUEST_TOAST_DURATION_MS,
                );
            }
        });
        destroyRef.onDestroy(() => this.clearDismissTimer());
    }

    private clearDismissTimer(): void {
        if (this.dismissTimer) clearTimeout(this.dismissTimer);
        this.dismissTimer = undefined;
    }
}
