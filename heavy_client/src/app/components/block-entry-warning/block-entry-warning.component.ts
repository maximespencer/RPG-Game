import { Component, OnDestroy, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { distinctUntilChanged, map, Subscription } from 'rxjs';

interface EntryWarning {
    event: string;
    data: { roomId: string; blockWarningToken: string };
}

@Component({
    selector: 'app-block-entry-warning',
    imports: [DestructiveDialogComponent],
    template: `@if (pending()) {
        <app-destructive-dialog
            message="join.blockedWarning"
            confirmLabel="join.enterAnyway"
            (okClicked)="respond(true)"
            (cancelClicked)="respond(false)"
        ></app-destructive-dialog>
        }`,
})
export class BlockEntryWarningComponent implements OnDestroy {
    readonly pending = signal<EntryWarning | null>(null);
    private readonly socket = inject(SocketClientService);
    private readonly router = inject(Router);
    private readonly subscriptions = new Subscription();
    private warningSubscription?: Subscription;

    constructor() {
        this.subscriptions.add(
            inject(AuthStateService)
                .currentUser$.pipe(
                    map((user) => user?.id ?? null),
                    distinctUntilChanged(),
                )
                .subscribe((userId) => {
                    this.pending.set(null);
                    this.warningSubscription?.unsubscribe();
                    if (userId) {
                        this.warningSubscription = this.socket
                            .onObservable<EntryWarning>('blockedUsersWarning')
                            .subscribe((warning) => this.pending.set(warning));
                    }
                }),
        );
        this.subscriptions.add(
            this.router.events.subscribe((event) => {
                if (event instanceof NavigationStart) this.pending.set(null);
            }),
        );
    }

    respond(accept: boolean): void {
        const warning = this.pending();
        this.pending.set(null);
        if (!warning) return;
        if (accept) this.socket.send(warning.event, warning.data);
        else {
            this.socket.send('blockedEntryCancelled', { roomId: warning.data.roomId });
            if (warning.event === 'joinRoom') void this.router.navigate(['/join']);
        }
    }

    ngOnDestroy(): void {
        this.warningSubscription?.unsubscribe();
        this.subscriptions.unsubscribe();
    }
}
