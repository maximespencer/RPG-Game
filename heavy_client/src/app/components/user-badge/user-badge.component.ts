import { CommonModule } from '@angular/common';
import { Component, inject, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';

@Component({
  selector: 'app-user-badge',
  imports: [CommonModule, MatIconModule],
  templateUrl: './user-badge.component.html',
  styleUrl: './user-badge.component.scss',
})
export class UserBadgeComponent {
  private readonly authStateService = inject(AuthStateService);
  private readonly supabaseService = inject(SupabaseService);
  private readonly router = inject(Router);

  // TEMPORAIRE: mis a false par la page d'attente, le temps de regler les bugs de
  // deconnexion en salle. A retirer (ici et dans wait-page) une fois corriges.
  @Input() canLogout = true;

  readonly currentUser$ = this.authStateService.currentUser$;

  avatarUrl(user: UserProfile): string {
    return user.customAvatarPath ? this.supabaseService.getAvatarPublicUrl(user.customAvatarPath) : user.avatar;
  }

  goToAccount(): void {
    this.router.navigate(['/account']);
  }

  async logout(): Promise<void> {
    await this.supabaseService.signOut();
    this.authStateService.setCurrentUser(null);
    this.router.navigate(['/welcome'], { state: { toast: AuthMessages.LoggedOut } });
  }
}
