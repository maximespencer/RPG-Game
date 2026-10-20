import { Injectable, signal } from '@angular/core';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';
import { BoutiqueItem, BoutiqueItemType } from '@app/models/boutique/boutique-item.model';

/**
 * Local-only boutique state: no server/wallet exists yet (see TODO on `buy`), so
 * ownership lives only for the lifetime of this service and is not persisted. Replace
 * with real API/wallet calls once the backend lands. Which owned game-avatar is used
 * is picked per match during character creation, not here (also deferred).
 */
@Injectable({ providedIn: 'root' })
export class BoutiqueStoreService {
    readonly catalog = signal<BoutiqueItem[]>(BOUTIQUE_CATALOG);

    private readonly ownedIds = signal<ReadonlySet<string>>(new Set());

    itemsByType(type: BoutiqueItemType): BoutiqueItem[] {
        return this.catalog().filter((item) => item.type === type);
    }

    isOwned(itemId: string): boolean {
        return this.ownedIds().has(itemId);
    }

    // TODO(currency): this unconditionally grants the item. Once the teammate's wallet
    // service exists, check/deduct the balance here before adding to `ownedIds`.
    buy(item: BoutiqueItem): void {
        if (this.isOwned(item.id)) return;
        const owned = new Set(this.ownedIds());
        owned.add(item.id);
        this.ownedIds.set(owned);
    }
}
