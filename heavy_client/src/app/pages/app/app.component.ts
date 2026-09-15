import { Component, HostListener, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ChatShellComponent } from '@app/components/chat-shell/chat-shell.component';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ElectronBridgeService } from '@app/services/electron-bridge/electron-bridge.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    imports: [RouterOutlet, ChatShellComponent],
})
export class AppComponent {
    private readonly authStateService = inject(AuthStateService);
    private readonly supabaseService = inject(SupabaseService);
    private readonly electronBridge = inject(ElectronBridgeService);

    constructor() {
        // window:beforeunload can't tell a real app close apart from a page refresh, and its
        // handler must return synchronously - the async signOut() calls never get a chance to
        // complete before Electron tears down the renderer. main.js instead delays the actual
        // window close (a real close only, not a reload) until this finishes or times out.
        this.electronBridge.onBeforeQuit(() => void this.handleAppClosing());
    }

    @HostListener('document:contextmenu', ['$event'])
    disableRightClick(event: MouseEvent) {
        event.preventDefault();
    }

    private async handleAppClosing(): Promise<void> {
        if (this.authStateService.isAuthenticated()) {
            try {
                await this.supabaseService.signOut();
            } catch {
                // Best-effort: the app must still be allowed to close if the auth server is unreachable.
            }
        }
        this.electronBridge.notifyQuitReady();
    }
}
