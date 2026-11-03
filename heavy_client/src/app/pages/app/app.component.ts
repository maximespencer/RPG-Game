import { BlockEntryWarningComponent } from '@app/components/block-entry-warning/block-entry-warning.component';
import { Component, HostListener, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ChatShellComponent } from '@app/components/chat-shell/chat-shell.component';
import { FriendRequestToastComponent } from '@app/components/friend-request-toast/friend-request-toast.component';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ElectronBridgeService } from '@app/services/electron-bridge/electron-bridge.service';
import { FriendshipStoreService } from '@app/services/friendship-store/friendship-store.service';
import { LanguageService } from '@app/services/language/language.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ThemeService } from '@app/services/theme/theme.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    imports: [BlockEntryWarningComponent, RouterOutlet, ChatShellComponent, FriendRequestToastComponent],
})
export class AppComponent {
    private readonly authStateService = inject(AuthStateService);
    private readonly supabaseService = inject(SupabaseService);
    private readonly electronBridge = inject(ElectronBridgeService);
    private readonly sessionPresenceService = inject(SessionPresenceService);

    constructor() {
        // Side-effect only: its constructor subscribes to apply the active theme to the document
        // as soon as the app boots. Not stored in a field - nothing here calls it again.
        inject(ThemeService);
        // Same for the language: restores the stored/account language on boot, whatever the route.
        inject(LanguageService);
        // Root-owned private friendship state follows the confirmed authentication lifecycle.
        inject(FriendshipStoreService);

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
            this.sessionPresenceService.close();
            try {
                await this.supabaseService.signOut();
            } catch {
                // Best-effort: the app must still be allowed to close if the auth server is unreachable.
            }
        }
        this.electronBridge.notifyQuitReady();
    }
}
