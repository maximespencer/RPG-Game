import { TestBed } from '@angular/core/testing';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';

const ITEMS_PER_TYPE = 4;

describe('BoutiqueStoreService', () => {
    let store: BoutiqueStoreService;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [BoutiqueStoreService] });
        store = TestBed.inject(BoutiqueStoreService);
    });

    it('seeds the catalog with 4 items per type', () => {
        expect(store.itemsByType('gameAvatar').length).toBe(ITEMS_PER_TYPE);
        expect(store.itemsByType('profileAvatar').length).toBe(ITEMS_PER_TYPE);
        expect(store.itemsByType('nameColor').length).toBe(ITEMS_PER_TYPE);
    });

    it('owns nothing by default', () => {
        const item = store.itemsByType('gameAvatar')[0];
        expect(store.isOwned(item.id)).toBeFalse();
    });

    it('buying an item marks it owned, idempotently', () => {
        const item = store.itemsByType('nameColor')[0];
        store.buy(item);
        store.buy(item);
        expect(store.isOwned(item.id)).toBeTrue();
    });

    it('buying one item does not affect another', () => {
        const [first, second] = store.itemsByType('gameAvatar');
        store.buy(first);
        expect(store.isOwned(first.id)).toBeTrue();
        expect(store.isOwned(second.id)).toBeFalse();
    });
});
