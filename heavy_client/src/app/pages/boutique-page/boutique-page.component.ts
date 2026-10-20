import { Component, inject } from '@angular/core';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { BoutiqueItem, BoutiqueItemType } from '@app/models/boutique/boutique-item.model';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
    selector: 'app-boutique-page',
    imports: [PageHeaderComponent, AlertModalComponent, TranslatePipe],
    templateUrl: './boutique-page.component.html',
    styleUrl: './boutique-page.component.scss',
})
export class BoutiquePageComponent {
    readonly store = inject(BoutiqueStoreService);
    readonly alertType = AlertType;
    private readonly translate = inject(TranslateService);

    activeSection: BoutiqueItemType = 'gameAvatar';
    pendingPurchase: BoutiqueItem | null = null;

    selectSection(section: BoutiqueItemType): void {
        this.activeSection = section;
    }

    requestPurchase(item: BoutiqueItem): void {
        if (this.store.isOwned(item.id)) return;
        this.pendingPurchase = item;
    }

    get purchaseConfirmationMessage(): string | null {
        const item = this.pendingPurchase;
        if (!item) return null;
        return this.translate.instant('boutique.confirmPurchase', { name: item.name, price: item.price });
    }

    handlePurchaseAction(action: string): void {
        const item = this.pendingPurchase;
        this.pendingPurchase = null;
        if (action === 'confirm' && item) this.store.buy(item);
    }
}
