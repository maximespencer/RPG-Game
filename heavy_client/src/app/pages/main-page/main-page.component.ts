import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { UserBadgeComponent } from '@app/components/user-badge/user-badge.component';
import { WalletBalanceComponent } from '@app/components/wallet-balance/wallet-balance.component';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-main-page',
    templateUrl: './main-page.component.html',
    styleUrls: ['./main-page.component.scss'],
    imports: [MatIconModule, UserBadgeComponent, TranslatePipe, WalletBalanceComponent],
})
export class MainPageComponent {
    readonly title: string = 'INVASION';
    constructor(
        private router: Router,
        readonly friendshipStore: FriendshipStoreService,
    ) {}

    goToCreation() {
        this.router.navigate(['/creation']);
    }

    goToAdmin() {
        this.router.navigate(['/admin']);
    }

    goToJoinGame() {
        this.router.navigate(['/join']);
    }

    goToFriends() {
        this.router.navigate(['/friends']);
    }

    goToBoutique() {
        this.router.navigate(['/boutique']);
    }
}
