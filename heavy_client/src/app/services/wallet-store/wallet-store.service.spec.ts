import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletApiService } from '@app/services/wallet-api/wallet-api.service';
import { WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { WalletUpdatedPayload } from '@common/interfaces/wallet/wallet.interface';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { WalletStoreService } from './wallet-store.service';

const STARTING_BALANCE = 100;
const BALANCE_AFTER_PURCHASE = 40;
const BALANCE_AFTER_GAME = 150;
const VICTORY_PRIZE = 50;

describe('WalletStoreService', () => {
    let store: WalletStoreService;
    let currentUser$: BehaviorSubject<{ id: string } | null>;
    let walletUpdates: Subject<WalletUpdatedPayload>;
    let reconnected$: Subject<void>;
    let api: jasmine.SpyObj<WalletApiService>;

    beforeEach(() => {
        currentUser$ = new BehaviorSubject<{ id: string } | null>(null);
        walletUpdates = new Subject<WalletUpdatedPayload>();
        reconnected$ = new Subject<void>();
        api = jasmine.createSpyObj('WalletApiService', ['getWallet', 'purchase']);
        api.getWallet.and.returnValue(of({ balance: STARTING_BALANCE, ownedItemIds: ['game-avatar-nebula'] }));
        const socket = jasmine.createSpyObj('SocketClientService', ['onObservable']);
        socket.onObservable.and.callFake((event: string) => (event === WALLET_UPDATED_EVENT ? walletUpdates : new Subject()));

        TestBed.configureTestingModule({
            providers: [
                WalletStoreService,
                { provide: AuthStateService, useValue: { currentUser$ } },
                { provide: WalletApiService, useValue: api },
                { provide: SocketClientService, useValue: socket },
                { provide: SessionPresenceService, useValue: { reconnected$ } },
            ],
        });
        store = TestBed.inject(WalletStoreService);
    });

    const signIn = async () => {
        currentUser$.next({ id: 'user-1' });
        await Promise.resolve();
    };

    it('shows nothing until an account signs in', () => {
        expect(store.balance()).toBeNull();
        expect(api.getWallet).not.toHaveBeenCalled();
    });

    it('loads the wallet of the account that signs in', async () => {
        await signIn();

        expect(store.balance()).toBe(STARTING_BALANCE);
        expect(store.isOwned('game-avatar-nebula')).toBeTrue();
    });

    it('updates the balance and remembers the reward as soon as the server pays a game', async () => {
        await signIn();

        walletUpdates.next({ balance: BALANCE_AFTER_GAME, reward: { roomId: 'room-1', amount: VICTORY_PRIZE, isWinner: true } });

        expect(store.balance()).toBe(BALANCE_AFTER_GAME);
        expect(store.rewardFor('room-1')).toEqual({ roomId: 'room-1', amount: VICTORY_PRIZE, isWinner: true });
        expect(store.rewardFor('room-2')).toBeNull();
    });

    it('reloads the wallet after a reconnect', async () => {
        await signIn();
        api.getWallet.calls.reset();

        reconnected$.next();

        expect(api.getWallet).toHaveBeenCalledTimes(1);
    });

    it('applies the wallet returned by a purchase', async () => {
        await signIn();
        api.purchase.and.returnValue(of({ balance: BALANCE_AFTER_PURCHASE, ownedItemIds: ['game-avatar-nebula', 'name-color-gold'] }));

        await expectAsync(store.purchase('name-color-gold')).toBeResolvedTo('purchased');

        expect(store.balance()).toBe(BALANCE_AFTER_PURCHASE);
        expect(store.isOwned('name-color-gold')).toBeTrue();
    });

    it('reports why a purchase was refused and changes nothing', async () => {
        await signIn();
        api.purchase.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: WalletErrorCode.InsufficientFunds } })));

        await expectAsync(store.purchase('game-avatar-phantom')).toBeResolvedTo(WalletErrorCode.InsufficientFunds);

        expect(store.balance()).toBe(STARTING_BALANCE);
        expect(store.isOwned('game-avatar-phantom')).toBeFalse();
    });

    it('reports a purchase that failed for another reason', async () => {
        await signIn();
        api.purchase.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

        await expectAsync(store.purchase('name-color-gold')).toBeResolvedTo('failed');
    });

    it('withholds the exclusive avatars that were not bought', async () => {
        await signIn();

        expect(store.canUseAvatar(AvatarEnum.Avatar1)).toBeTrue();
        expect(store.canUseAvatar(AvatarEnum.Avatar13)).toBeTrue();
        expect(store.canUseAvatar(AvatarEnum.Avatar14)).toBeFalse();
        // Avatars 9 to 12 used to be sold; they are free again.
        expect(store.canUseAvatar(AvatarEnum.Avatar12)).toBeTrue();
    });

    it('forgets everything on sign-out', async () => {
        await signIn();

        currentUser$.next(null);
        walletUpdates.next({ balance: BALANCE_AFTER_GAME });

        expect(store.balance()).toBeNull();
        expect(store.isOwned('game-avatar-nebula')).toBeFalse();
    });
});
