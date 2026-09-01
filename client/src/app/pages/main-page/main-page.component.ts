import { Component } from '@angular/core';
import { Router } from '@angular/router';


@Component({
    selector: 'app-main-page',
    templateUrl: './main-page.component.html',
    styleUrls: ['./main-page.component.scss'],
    imports: [],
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
