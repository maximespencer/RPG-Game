import { Component, HostListener } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    imports: [RouterOutlet],
})
export class AppComponent {
    @HostListener('document:contextmenu', ['$event'])
    disableRightClick(event: MouseEvent) {
        event.preventDefault();
    }

}
