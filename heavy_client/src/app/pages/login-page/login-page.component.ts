import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { TranslatePipe } from '@ngx-translate/core';

// What a page navigating here may pass as router state: a message to show on arrival, e.g. after a
// password reset.
export interface LoginNavigationState {
    toast?: string;
}

@Component({
    selector: 'app-login-page',
    imports: [FormsModule, AlertModalComponent, MatIconModule, NoWhitespaceDirective, TranslatePipe],
    templateUrl: './login-page.component.html',
    styleUrl: './login-page.component.scss',
})
export class LoginPageComponent {
    protected readonly alertType = AlertType;

    identifier = '';
    password = '';
    isLoading = false;
    errorMessage: string | null = null;
    showPassword = false;
    toastMessage: string | null;

    constructor(
        private readonly supabaseService: SupabaseService,
        private readonly authStateService: AuthStateService,
        private readonly sessionPresenceService: SessionPresenceService,
        private readonly router: Router,
    ) {
        // Only valid during construction - getCurrentNavigation() returns null afterwards.
        const navigationState = this.router.getCurrentNavigation()?.extras.state as LoginNavigationState | undefined;
        this.toastMessage = navigationState?.toast ?? null;
    }

    get isSubmitDisabled(): boolean {
        return this.isLoading || !this.identifier.trim() || !this.password;
    }

    async submit(): Promise<void> {
        if (this.isSubmitDisabled) return;

        this.isLoading = true;
        this.errorMessage = null;

        let claimed = false;
        try {
            // Trimmed so a pasted identifier with stray spaces still matches; the password is used as typed.
            await this.supabaseService.signInWithPassword(this.identifier.trim(), this.password);
            claimed = true;

            const session = await this.supabaseService.getSession();
            const profile = session ? await this.supabaseService.getProfile(session.user.id) : null;
            if (!session || !profile?.isOnline) {
                throw new Error(AuthMessages.ServiceUnavailable);
            }
            // Only the server renews the lease claimed above. Letting the user in before it confirms would
            // leave the account unprotected once the lease runs out, so an unreachable server fails the login.
            await this.sessionPresenceService.start(session);
            this.authStateService.setCurrentUser(profile);

            this.router.navigate(['/home']);
        } catch (err) {
            if (claimed) {
                try {
                    await this.supabaseService.signOut();
                } catch {
                    // Preserve the original failure; no user is published to the application.
                }
            }
            this.errorMessage = (err as Error).message;
        } finally {
            this.isLoading = false;
        }
    }

    goToForgotPassword(): void {
        this.router.navigate(['/forgot-password']);
    }

    goToSignup(): void {
        this.router.navigate(['/signup']);
    }

    togglePasswordVisibility(): void {
        this.showPassword = !this.showPassword;
    }

    goBack(): void {
        this.router.navigate(['/welcome']);
    }
}
