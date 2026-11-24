import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { FriendshipsApiService } from '@app/services/friendships-api/friendships-api.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { FriendshipErrorCode } from '@common/enums/friendship-error-code.enum';
import {
    FriendProfileSummary,
    FriendSearchResult,
    FriendsChangedPayload,
    FriendsChangeKind,
    FriendsSnapshot,
} from '@common/interfaces/friends/friends.interface';
import { firstValueFrom, Subscription } from 'rxjs';

export const FRIEND_SEARCH_DEBOUNCE_MS = 275;

type MutationKind = 'send' | 'accept' | 'reject' | 'cancel' | 'remove' | 'block' | 'unblock';

export type FriendsToastKind = 'requestReceived' | 'friendOnline';

export interface FriendsToastNotification {
    kind: FriendsToastKind;
    id: string;
    username: string;
}

@Injectable({ providedIn: 'root' })
export class FriendshipStoreService {
    readonly snapshot = signal<FriendsSnapshot | null>(null);
    readonly snapshotLoading = signal(false);
    readonly snapshotError = signal(false);
    readonly pendingIncomingCount = computed(() => this.snapshot()?.incomingRequests.length ?? 0);
    readonly mutationErrorKey = signal<string | null>(null);
    readonly changeNoticeKey = signal<string | null>(null);
    readonly changeNoticeParams = signal<Record<string, string>>({});
    readonly toastNotifications = signal<readonly FriendsToastNotification[]>([]);

    readonly blockedUsers = signal<FriendProfileSummary[]>([]);
    readonly blocksLoading = signal(false);
    readonly blocksError = signal(false);
    private blocksVersion = 0;
    private blocksActive = false;

    readonly searchTerm = signal('');
    readonly searchResults = signal<FriendSearchResult[]>([]);
    readonly searchLoading = signal(false);
    readonly searchError = signal(false);
    readonly searchActive = signal(false);

    private readonly mutationKeys = signal<ReadonlySet<string>>(new Set());
    private lifecycleSubscription = new Subscription();
    private activeUserId: string | null = null;
    private lifecycleGeneration = 0;
    private snapshotRequestVersion = 0;
    private searchRequestVersion = 0;
    private searchTimer?: ReturnType<typeof setTimeout>;
    private stopProfileChanges?: () => void;
    private toastSequence = 0;

    constructor(
        private readonly authState: AuthStateService,
        private readonly api: FriendshipsApiService,
        private readonly socket: SocketClientService,
        private readonly sessionPresence: SessionPresenceService,
        private readonly supabase: SupabaseService,
    ) {
        this.authState.currentUser$.subscribe((user) => {
            if (user?.id === this.activeUserId) return;
            if (user) this.start(user.id);
            else this.stop();
        });
    }

    retrySnapshot(): void {
        void this.refreshSnapshot();
    }

    async refreshSnapshot(): Promise<FriendsSnapshot | null> {
        if (!this.activeUserId) return null;
        const generation = this.lifecycleGeneration;
        const requestVersion = ++this.snapshotRequestVersion;
        this.snapshotLoading.set(true);
        this.snapshotError.set(false);
        try {
            const snapshot = await firstValueFrom(this.api.getSnapshot());
            if (generation === this.lifecycleGeneration && requestVersion === this.snapshotRequestVersion) this.snapshot.set(snapshot);
            return generation === this.lifecycleGeneration ? snapshot : null;
        } catch {
            if (generation === this.lifecycleGeneration && requestVersion === this.snapshotRequestVersion) this.snapshotError.set(true);
            return null;
        } finally {
            if (generation === this.lifecycleGeneration && requestVersion === this.snapshotRequestVersion) this.snapshotLoading.set(false);
        }
    }

    isMutationPending(kind: MutationKind, id: string): boolean {
        return this.mutationKeys().has(this.mutationKey(kind, id));
    }

    async sendRequest(targetUserId: string): Promise<void> {
        await this.runMutation('send', targetUserId, () => firstValueFrom(this.api.sendRequest(targetUserId)));
    }

    async acceptRequest(requestId: string): Promise<void> {
        await this.runMutation('accept', requestId, () => firstValueFrom(this.api.acceptRequest(requestId)));
    }

    async rejectRequest(requestId: string): Promise<void> {
        await this.runMutation('reject', requestId, () => firstValueFrom(this.api.rejectRequest(requestId)));
    }

    async cancelRequest(requestId: string): Promise<void> {
        await this.runMutation('cancel', requestId, () => firstValueFrom(this.api.cancelRequest(requestId)));
    }

    async removeFriend(friendId: string): Promise<void> {
        await this.runMutation('remove', friendId, () => firstValueFrom(this.api.removeFriend(friendId)));
    }

    async loadBlockedUsers(): Promise<void> {
        this.blocksActive = true;
        const generation = this.lifecycleGeneration;
        const version = ++this.blocksVersion;
        this.blocksLoading.set(true);
        this.blocksError.set(false);
        try {
            const users = await firstValueFrom(this.api.getBlockedUsers());
            if (generation === this.lifecycleGeneration && version === this.blocksVersion) this.blockedUsers.set(users);
        } catch {
            if (generation === this.lifecycleGeneration && version === this.blocksVersion) this.blocksError.set(true);
        } finally {
            if (generation === this.lifecycleGeneration && version === this.blocksVersion) this.blocksLoading.set(false);
        }
    }

    async blockUser(id: string): Promise<void> {
        await this.runMutation('block', id, () => firstValueFrom(this.api.blockUser(id)));
    }

    async unblockUser(id: string): Promise<void> {
        await this.runMutation('unblock', id, () => firstValueFrom(this.api.unblockUser(id)));
    }

    setSearchTerm(term: string): void {
        const normalized = term.trim();
        this.searchTerm.set(term);
        this.searchRequestVersion++;
        this.clearSearchTimer();
        this.searchError.set(false);
        if (normalized.length < 2) {
            this.searchResults.set([]);
            this.searchLoading.set(false);
            return;
        }
        if (!this.searchActive()) return;

        this.searchLoading.set(true);
        this.searchTimer = setTimeout(() => void this.performSearch(normalized), FRIEND_SEARCH_DEBOUNCE_MS);
    }

    activateSearch(): void {
        this.searchActive.set(true);
        void this.rerunCurrentSearch({ showLoading: true });
    }

    deactivateSearch(): void {
        if (!this.searchActive()) return;
        this.searchActive.set(false);
        this.searchRequestVersion++;
        this.clearSearchTimer();
        this.searchLoading.set(false);
    }

    clearMessages(): void {
        this.mutationErrorKey.set(null);
        this.changeNoticeKey.set(null);
        this.changeNoticeParams.set({});
    }

    dismissToastNotification(id: string): void {
        this.toastNotifications.update((notifications) => notifications.filter((notification) => notification.id !== id));
    }

    private start(userId: string): void {
        this.stop();
        this.activeUserId = userId;
        const generation = this.lifecycleGeneration;
        let hasSubscribed = false;
        this.stopProfileChanges = this.supabase.watchProfileChanges(
            () => this.handleProfileChanged(),
            () => {
                if (hasSubscribed) this.handleProfileChanged();
                hasSubscribed = true;
            },
        );
        this.lifecycleSubscription.add(
            this.socket.onObservable<FriendsChangedPayload>(FRIENDS_CHANGED_EVENT).subscribe((payload) => {
                if (generation !== this.lifecycleGeneration) return;
                if (payload.kind !== 'presenceChanged' && !(payload.kind === 'blockingChanged' && payload.silent)) {
                    const rejectedUsername =
                        payload.kind === 'requestRejected'
                            ? this.snapshot()?.outgoingRequests.find((request) => request.id === payload.requestId)?.profile.username
                            : undefined;
                    this.changeNoticeKey.set(rejectedUsername ? 'friends.notices.requestRejectedBy' : this.noticeKey(payload.kind));
                    this.changeNoticeParams.set(rejectedUsername ? { username: rejectedUsername } : {});
                }
                void this.handleFriendsChanged(payload, generation);
            }),
        );
        this.lifecycleSubscription.add(this.sessionPresence.reconnected$.subscribe(() => void this.refreshAfterReconnect(generation)));
        void this.refreshSnapshot();
    }

    private stop(): void {
        this.lifecycleGeneration++;
        this.snapshotRequestVersion++;
        this.searchRequestVersion++;
        this.activeUserId = null;
        this.lifecycleSubscription.unsubscribe();
        this.lifecycleSubscription = new Subscription();
        this.deactivateSearch();
        this.stopProfileChanges?.();
        this.stopProfileChanges = undefined;
        this.clearSearchTimer();
        this.blocksVersion++;
        this.blocksActive = false;
        this.blockedUsers.set([]);
        this.blocksLoading.set(false);
        this.blocksError.set(false);
        this.snapshot.set(null);
        this.snapshotLoading.set(false);
        this.snapshotError.set(false);
        this.mutationKeys.set(new Set());
        this.mutationErrorKey.set(null);
        this.changeNoticeKey.set(null);
        this.changeNoticeParams.set({});
        this.toastNotifications.set([]);
        this.searchTerm.set('');
        this.searchResults.set([]);
        this.searchLoading.set(false);
        this.searchError.set(false);
    }

    private async runMutation(kind: MutationKind, id: string, operation: () => Promise<unknown>): Promise<void> {
        const key = this.mutationKey(kind, id);
        if (this.mutationKeys().has(key)) return;

        this.setMutationPending(key, true);
        this.mutationErrorKey.set(null);
        try {
            await operation();
            if (this.blocksActive) await this.loadBlockedUsers();
            await this.refreshSnapshot();
            if (this.searchActive()) await this.rerunCurrentSearch();
        } catch (error) {
            this.mutationErrorKey.set(this.errorKey(error));
            if (
                (error as HttpErrorResponse)?.status === HttpStatusCode.NotFound ||
                (error as HttpErrorResponse)?.error?.code === FriendshipErrorCode.RequestAlreadyReceived
            ) {
                await this.refreshSnapshot();
                if (this.searchActive()) await this.rerunCurrentSearch();
            }
        } finally {
            this.setMutationPending(key, false);
        }
    }

    // Any profile row changing (avatar, username, ...) is reason enough to refresh: unfiltered, same
    // trade-off search already made, just extended to the whole login session instead of only while
    // searching.
    private handleProfileChanged(): void {
        void this.refreshSnapshot();
        if (this.searchActive()) void this.rerunCurrentSearch();
    }

    private async handleFriendsChanged(payload: FriendsChangedPayload, generation: number): Promise<void> {
        const previouslyOfflineIds = new Set(
            this.snapshot()
                ?.friends.filter((friend) => !friend.isOnline)
                .map((friend) => friend.id) ?? [],
        );
        const snapshot = await this.refreshSnapshot();
        if (generation !== this.lifecycleGeneration) return;

        if (payload.kind === 'blockingChanged' && this.blocksActive) await this.loadBlockedUsers();
        if (payload.kind === 'blockingChanged') this.toastNotifications.set([]);
        if (payload.kind === 'presenceChanged' && snapshot) {
            const newlyOnline = snapshot.friends.filter((friend) => friend.isOnline && previouslyOfflineIds.has(friend.id));
            if (newlyOnline.length > 0) {
                this.toastNotifications.update((notifications) => [
                    ...notifications,
                    ...newlyOnline.map((friend) => ({
                        kind: 'friendOnline' as const,
                        id: `friend-online-${friend.id}-${++this.toastSequence}`,
                        username: friend.username,
                    })),
                ]);
            }
        }
        if (payload.kind === 'requestReceived') {
            const request = snapshot?.incomingRequests.find((incomingRequest) => incomingRequest.id === payload.requestId);
            if (request) {
                this.toastNotifications.update((notifications) =>
                    notifications.some((notification) => notification.id === request.id)
                        ? notifications
                        : [...notifications, { kind: 'requestReceived', id: request.id, username: request.profile.username }],
                );
            }
        }
        if (this.searchActive()) await this.rerunCurrentSearch();
    }

    private async refreshAfterReconnect(generation: number): Promise<void> {
        if (generation !== this.lifecycleGeneration) return;
        await this.refreshSnapshot();
        if (this.blocksActive) await this.loadBlockedUsers();
        if (this.searchActive()) await this.rerunCurrentSearch();
    }

    private async rerunCurrentSearch({ showLoading } = { showLoading: false }): Promise<void> {
        const term = this.searchTerm().trim();
        this.clearSearchTimer();
        if (!this.searchActive() || term.length < 2) {
            this.searchResults.set([]);
            this.searchLoading.set(false);
            return;
        }
        // A background refresh keeps the displayed results; there is nothing to keep while loading or on error.
        await this.performSearch(term, showLoading || this.searchLoading() || this.searchError());
    }

    private async performSearch(term: string, showLoading = true): Promise<void> {
        if (!this.searchActive() || term !== this.searchTerm().trim()) return;
        const generation = this.lifecycleGeneration;
        const requestVersion = ++this.searchRequestVersion;
        if (showLoading) {
            this.searchLoading.set(true);
            this.searchError.set(false);
        }
        try {
            const results = await firstValueFrom(this.api.search(term));
            if (this.isCurrentSearch(generation, requestVersion, term)) this.searchResults.set(results);
        } catch {
            if (showLoading && this.isCurrentSearch(generation, requestVersion, term)) this.searchError.set(true);
        } finally {
            if (this.isCurrentSearch(generation, requestVersion, term)) this.searchLoading.set(false);
        }
    }

    private isCurrentSearch(generation: number, requestVersion: number, term: string): boolean {
        return generation === this.lifecycleGeneration && requestVersion === this.searchRequestVersion && term === this.searchTerm().trim();
    }

    private setMutationPending(key: string, pending: boolean): void {
        const keys = new Set(this.mutationKeys());
        if (pending) keys.add(key);
        else keys.delete(key);
        this.mutationKeys.set(keys);
    }

    private mutationKey(kind: MutationKind, id: string): string {
        return `${kind}:${id}`;
    }

    private clearSearchTimer(): void {
        if (this.searchTimer) clearTimeout(this.searchTimer);
        this.searchTimer = undefined;
    }

    private noticeKey(kind: FriendsChangeKind): string {
        return `friends.notices.${kind}`;
    }

    private errorKey(error: unknown): string {
        const code = (error as HttpErrorResponse)?.error?.code as FriendshipErrorCode | 'USER_BLOCKED' | undefined;
        switch (code) {
            case 'USER_BLOCKED':
                return 'friends.errors.userBlocked';
            case FriendshipErrorCode.RequestAlreadySent:
                return 'friends.errors.requestAlreadySent';
            case FriendshipErrorCode.RequestAlreadyReceived:
                return 'friends.errors.requestAlreadyReceived';
            case FriendshipErrorCode.AlreadyFriends:
                return 'friends.errors.alreadyFriends';
            default:
                return 'friends.errors.actionFailed';
        }
    }
}
