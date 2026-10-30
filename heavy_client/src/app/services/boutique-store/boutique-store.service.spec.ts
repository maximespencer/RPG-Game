import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';

const ITEMS_PER_TYPE = 4;

describe('BoutiqueStoreService', () => {
    let store: BoutiqueStoreService;
    const balance = signal<number | null>(null);
    const wallet = { balance, isOwned: jasmine.createSpy('isOwned'), purchase: jasmine.createSpy('purchase') };

    beforeEach(() => {
        balance.set(null);
        wallet.isOwned.and.returnValue(false);
        wallet.purchase.and.resolveTo('purchased');
        TestBed.configureTestingModule({ providers: [BoutiqueStoreService, { provide: WalletStoreService, useValue: wallet }] });
        store = TestBed.inject(BoutiqueStoreService);
    });

    it('seeds the catalog with 4 items per type', () => {
        expect(store.itemsByType('gameAvatar').length).toBe(ITEMS_PER_TYPE);
        expect(store.itemsByType('profileAvatar').length).toBe(ITEMS_PER_TYPE);
        expect(store.itemsByType('nameColor').length).toBe(ITEMS_PER_TYPE);
    });

    it('prices every item', () => {
        expect(store.catalog().every((item) => item.price > 0)).toBeTrue();
    });

    it('reads ownership from the wallet', () => {
        wallet.isOwned.and.callFake((id: string) => id === 'name-color-gold');
        expect(store.isOwned('name-color-gold')).toBeTrue();
        expect(store.isOwned('name-color-pink')).toBeFalse();
    });

    it('can only afford what the balance covers', () => {
        const [cheapest] = store.itemsByType('nameColor');
        expect(store.canAfford(cheapest)).toBeFalse();
        balance.set(cheapest.price - 1);
        expect(store.canAfford(cheapest)).toBeFalse();
        balance.set(cheapest.price);
        expect(store.canAfford(cheapest)).toBeTrue();
    });

    it('buys through the wallet', async () => {
        const item = store.itemsByType('nameColor')[0];
        await expectAsync(store.buy(item)).toBeResolvedTo('purchased');
        expect(wallet.purchase).toHaveBeenCalledWith(item.id);
    });
});
