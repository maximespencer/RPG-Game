import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { TranslatePipe } from '@ngx-translate/core';

// The account's coins, updated as soon as the server reports a gain or a purchase.
@Component({
    selector: 'app-wallet-balance',
    imports: [MatIconModule, TranslatePipe],
    templateUrl: './wallet-balance.component.html',
    styleUrl: './wallet-balance.component.scss',
})
export class WalletBalanceComponent {
    readonly wallet = inject(WalletStoreService);
}
