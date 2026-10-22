import { Injectable, inject, signal } from '@angular/core';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';
import { BoutiqueItem, BoutiqueItemType } from '@app/models/boutique/boutique-item.model';
import { PurchaseOutcome, WalletStoreService } from '@app/services/wallet-store/wallet-store.service';

/**
 * The boutique's catalog, with what the account owns and can afford read from its wallet: the
 * server checks the balance and charges every purchase. Which owned game avatar is used is picked
 * per match during character creation, not here.
 */
@Injectable({ providedIn: 'root' })
export class BoutiqueStoreService {
    readonly catalog = signal<BoutiqueItem[]>(BOUTIQUE_CATALOG);
    readonly wallet = inject(WalletStoreService);

    itemsByType(type: BoutiqueItemType): BoutiqueItem[] {
        return this.catalog().filter((item) => item.type === type);
    }

    isOwned(itemId: string): boolean {
        return this.wallet.isOwned(itemId);
    }

    canAfford(item: BoutiqueItem): boolean {
        const balance = this.wallet.balance();
        return balance !== null && balance >= item.price;
    }

    buy(item: BoutiqueItem): Promise<PurchaseOutcome> {
        return this.wallet.purchase(item.id);
    }
}
