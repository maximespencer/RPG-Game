import { Component, inject } from '@angular/core';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { WalletBalanceComponent } from '@app/components/wallet-balance/wallet-balance.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { BoutiqueItem, BoutiqueItemType } from '@app/models/boutique/boutique-item.model';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';
import { EquipmentService } from '@app/services/equipment/equipment.service';
import { PurchaseOutcome } from '@app/services/wallet-store/wallet-store.service';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

const PURCHASE_ERROR_KEYS: Record<Exclude<PurchaseOutcome, 'purchased'>, string> = {
    [WalletErrorCode.InsufficientFunds]: 'boutique.errors.insufficientFunds',
    [WalletErrorCode.ItemAlreadyOwned]: 'boutique.errors.alreadyOwned',
    [WalletErrorCode.UnknownItem]: 'boutique.errors.unknownItem',
    failed: 'boutique.errors.failed',
};

@Component({
    selector: 'app-boutique-page',
    imports: [PageHeaderComponent, AlertModalComponent, TranslatePipe, WalletBalanceComponent],
    templateUrl: './boutique-page.component.html',
    styleUrl: './boutique-page.component.scss',
})
export class BoutiquePageComponent {
    readonly store = inject(BoutiqueStoreService);
    readonly equipment = inject(EquipmentService);
    readonly alertType = AlertType;
    private readonly translate = inject(TranslateService);

    activeSection: BoutiqueItemType = 'gameAvatar';
    pendingPurchase: BoutiqueItem | null = null;
    purchaseErrorKey: string | null = null;
    isPurchasing = false;
    isEquipping = false;

    selectSection(section: BoutiqueItemType): void {
        this.activeSection = section;
    }

    // Refused on the spot when the balance is visibly too low; the server checks it again anyway.
    requestPurchase(item: BoutiqueItem): void {
        if (this.store.isOwned(item.id) || this.isPurchasing) return;
        if (!this.store.canAfford(item)) {
            this.purchaseErrorKey = PURCHASE_ERROR_KEYS[WalletErrorCode.InsufficientFunds];
            return;
        }
        this.pendingPurchase = item;
    }

    get purchaseConfirmationMessage(): string | null {
        const item = this.pendingPurchase;
        if (!item) return null;
        return this.translate.instant('boutique.confirmPurchase', { name: item.name, price: item.price });
    }

    async handlePurchaseAction(action: string): Promise<void> {
        const item = this.pendingPurchase;
        this.pendingPurchase = null;
        if (action !== 'confirm' || !item) return;

        this.isPurchasing = true;
        const outcome = await this.store.buy(item);
        this.isPurchasing = false;
        if (outcome !== 'purchased') this.purchaseErrorKey = PURCHASE_ERROR_KEYS[outcome];
    }

    async equip(item: BoutiqueItem): Promise<void> {
        await this.runEquip(() => this.equipment.equip(item));
    }

    async unequipNameColor(): Promise<void> {
        await this.runEquip(() => this.equipment.setNameColor(null));
    }

    private async runEquip(operation: () => Promise<boolean>): Promise<void> {
        if (this.isEquipping) return;
        this.isEquipping = true;
        const saved = await operation();
        this.isEquipping = false;
        if (!saved) this.purchaseErrorKey = 'boutique.errors.equipFailed';
    }
}
