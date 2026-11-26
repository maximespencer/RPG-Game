import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { CommonModule } from '@angular/common';
import { Component, inject, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AccountTab } from '@app/enums/account/account-tab.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-user-badge',
    imports: [CommonModule, MatIconModule, TranslatePipe, NameColorPipe],
    templateUrl: './user-badge.component.html',
    styleUrl: './user-badge.component.scss',
})
export class UserBadgeComponent {
    private readonly authStateService = inject(AuthStateService);
    private readonly supabaseService = inject(SupabaseService);
    private readonly router = inject(Router);

    // Lets the page leave what it is in (e.g. a waiting room) before the badge takes the user elsewhere,
    // while the socket is still open: logging out closes it.
    @Input() beforeLeave?: () => void;
    // When set, going to the account page or logging out waits in pendingLeave for confirmLeave(). The
    // host draws the confirmation: inside PageHeader, a fixed backdrop would be clipped to the header
    // (its backdrop-filter makes it the containing block).
    @Input() leaveWarning = '';
    // The account page's Back leads home instead of this page (e.g. the stats page: the server only
    // sends a game's stats once, so a page opened again would be empty).
    @Input() accountBackHome = false;

    pendingLeave: (() => Promise<void>) | null = null;

    readonly currentUser$ = this.authStateService.currentUser$;

    avatarUrl(user: UserProfile): string {
        return user.customAvatarPath ? this.supabaseService.getAvatarPublicUrl(user.customAvatarPath) : user.avatar;
    }

    async goToAccount(): Promise<void> {
        await this.leave(async () => {
            await this.router.navigate(['/account'], { state: this.accountState() });
        });
    }

    async goToPreferences(): Promise<void> {
        await this.leave(async () => {
            await this.router.navigate(['/account'], { state: { ...this.accountState(), tab: AccountTab.Preferences } });
        });
    }

    async logout(): Promise<void> {
        await this.leave(async () => {
            await this.authStateService.logOut();
            this.router.navigate(['/welcome'], { state: { toast: AuthMessages.LoggedOut } });
        });
    }

    async confirmLeave(): Promise<void> {
        const action = this.pendingLeave;
        this.pendingLeave = null;
        if (action) await this.runLeave(action);
    }

    cancelLeave(): void {
        this.pendingLeave = null;
    }

    // The account page's Back returns here, unless this page is left for good on the way out (beforeLeave):
    // the waiting room, quit before reaching the account page, can't be returned to.
    private accountState(): { returnUrl?: string } {
        return this.beforeLeave || this.accountBackHome ? {} : { returnUrl: this.router.url };
    }

    private async leave(action: () => Promise<void>): Promise<void> {
        if (this.leaveWarning) {
            this.pendingLeave = action;
            return;
        }
        await this.runLeave(action);
    }

    private async runLeave(action: () => Promise<void>): Promise<void> {
        this.beforeLeave?.();
        await action();
    }
}
