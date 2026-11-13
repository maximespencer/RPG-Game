import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { TranslatePipe } from '@ngx-translate/core';

// The account's coins, updated as soon as the server reports a gain or a purchase.
@Component({
    selector: 'app-wallet-balance',
    imports: [MatIconModule, TranslatePipe, NgTemplateOutlet],
    templateUrl: './wallet-balance.component.html',
    styleUrl: './wallet-balance.component.scss',
})
export class WalletBalanceComponent {
    @Input() shopButton = false;
    @Output() shopClick = new EventEmitter<void>();

    readonly wallet = inject(WalletStoreService);
}
