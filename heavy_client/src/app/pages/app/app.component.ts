import { Component, HostListener } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ChatShellComponent } from '@app/components/chat-shell/chat-shell.component';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    imports: [RouterOutlet, ChatShellComponent],
})
export class AppComponent {
    @HostListener('document:contextmenu', ['$event'])
    disableRightClick(event: MouseEvent) {
        event.preventDefault();
    }

}
