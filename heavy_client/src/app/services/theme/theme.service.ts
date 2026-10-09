import { Injectable, inject } from '@angular/core';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ThemeEnum } from '@common/enums/theme.enum';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly authStateService = inject(AuthStateService);
  private readonly supabaseService = inject(SupabaseService);

  constructor() {
    this.authStateService.currentUser$.subscribe((user) => this.apply(user?.theme ?? ThemeEnum.Dark));
  }

  async setTheme(theme: ThemeEnum): Promise<void> {
    const user = this.authStateService.currentUser$.value;
    if (!user || user.theme === theme) return;

    const previous = user.theme;
    this.authStateService.setCurrentUser({ ...user, theme });
    try {
      await this.supabaseService.updateProfile(user.id, { theme });
    } catch (error) {
      this.authStateService.setCurrentUser({ ...user, theme: previous });
      throw error;
    }
  }

  private apply(theme: ThemeEnum): void {
    document.documentElement.setAttribute('data-theme', theme);
  }
}
