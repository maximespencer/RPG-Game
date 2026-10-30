import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletApiService } from '@app/services/wallet-api/wallet-api.service';
import { EXCLUSIVE_GAME_AVATARS, EXCLUSIVE_PROFILE_AVATARS, WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { GameReward, WalletSnapshot, WalletUpdatedPayload } from '@common/interfaces/wallet/wallet.interface';
import { firstValueFrom, Subscription } from 'rxjs';

export type PurchaseOutcome = 'purchased' | WalletErrorCode | 'failed';

const EXCLUSIVE_ITEM_BY_AVATAR = new Map<string, string>(
    [...Object.entries(EXCLUSIVE_GAME_AVATARS), ...Object.entries(EXCLUSIVE_PROFILE_AVATARS)].map(([itemId, avatar]) => [avatar, itemId]),
);

/**
 * The signed-in account's coins and boutique items, as the server keeps them: read on login and
 * after a reconnect, then kept current by the server's walletUpdated pushes (game rewards, purchases).
 */
@Injectable({ providedIn: 'root' })
export class WalletStoreService {
    readonly balance = signal<number | null>(null);
    readonly ownedItemIds = signal<ReadonlySet<string>>(new Set());
    // What the last game paid this account, for its end-of-game screens.
    readonly lastReward = signal<GameReward | null>(null);

    private lifecycleSubscription = new Subscription();
    private activeUserId: string | null = null;
    private generation = 0;

    constructor(
        private readonly authState: AuthStateService,
        private readonly api: WalletApiService,
        private readonly socket: SocketClientService,
        private readonly sessionPresence: SessionPresenceService,
    ) {
        this.authState.currentUser$.subscribe((user) => {
            if (user?.id === this.activeUserId) return;
            if (user) this.start(user.id);
            else this.stop();
        });
    }

    isOwned(itemId: string): boolean {
        return this.ownedItemIds().has(itemId);
    }

    // Any avatar (game or profile) not sold in the boutique is free for everyone.
    canUseAvatar(avatar: AvatarEnum | ProfileAvatarEnum): boolean {
        const itemId = EXCLUSIVE_ITEM_BY_AVATAR.get(avatar);
        return !itemId || this.isOwned(itemId);
    }

    rewardFor(roomId: string | null): GameReward | null {
        const reward = this.lastReward();
        return reward && reward.roomId === roomId ? reward : null;
    }

    async refresh(): Promise<void> {
        if (!this.activeUserId) return;
        const generation = this.generation;
        try {
            const wallet = await firstValueFrom(this.api.getWallet());
            if (generation === this.generation) this.apply(wallet);
        } catch {
            // Keeps what is shown; the next push or reconnect brings it up to date.
        }
    }

    async purchase(itemId: string): Promise<PurchaseOutcome> {
        const generation = this.generation;
        try {
            const wallet = await firstValueFrom(this.api.purchase(itemId));
            if (generation === this.generation) this.apply(wallet);
            return 'purchased';
        } catch (error) {
            const code = (error as HttpErrorResponse)?.error?.code;
            return Object.values(WalletErrorCode).includes(code) ? code : 'failed';
        }
    }

    private apply(wallet: WalletSnapshot): void {
        this.balance.set(wallet.balance);
        this.ownedItemIds.set(new Set(wallet.ownedItemIds));
    }

    private start(userId: string): void {
        this.stop();
        this.activeUserId = userId;
        const generation = this.generation;
        this.lifecycleSubscription.add(
            this.socket.onObservable<WalletUpdatedPayload>(WALLET_UPDATED_EVENT).subscribe((payload) => {
                if (generation !== this.generation) return;
                this.balance.set(payload.balance);
                if (payload.reward) this.lastReward.set(payload.reward);
            }),
        );
        this.lifecycleSubscription.add(this.sessionPresence.reconnected$.subscribe(() => void this.refresh()));
        void this.refresh();
    }

    private stop(): void {
        this.generation++;
        this.activeUserId = null;
        this.lifecycleSubscription.unsubscribe();
        this.lifecycleSubscription = new Subscription();
        this.balance.set(null);
        this.ownedItemIds.set(new Set());
        this.lastReward.set(null);
    }
}
