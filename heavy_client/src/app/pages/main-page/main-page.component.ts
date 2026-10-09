import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { UserBadgeComponent } from '@app/components/user-badge/user-badge.component';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-main-page',
    templateUrl: './main-page.component.html',
    styleUrls: ['./main-page.component.scss'],
    imports: [UserBadgeComponent, TranslatePipe],
})
export class MainPageComponent {
    readonly title: string = 'INVASION';
    constructor(private router: Router) {}

    goToCreation() {
        this.router.navigate(['/creation']);
    }

    goToAdmin() {
        this.router.navigate(['/admin']);
    }

    goToJoinGame() {
        this.router.navigate(['/join']);
    }
}
