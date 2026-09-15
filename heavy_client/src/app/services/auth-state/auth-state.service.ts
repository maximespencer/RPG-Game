import { Injectable } from '@angular/core';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { Session } from '@supabase/supabase-js';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AuthStateService {
  readonly currentUser$ = new BehaviorSubject<UserProfile | null>(null);

  private initialized = false;

  constructor(private readonly supabaseService: SupabaseService) {
    try {
      this.supabaseService.onAuthStateChange().subscribe({
        next: ({ session }) => this.refreshFromSession(session),
        error: () => this.handleUnavailable(),
      });
    } catch {
      this.handleUnavailable();
    }
  }

  // Must never reject: guards await this, so an unreachable/misconfigured server has to fall back to "not authenticated" instead of breaking navigation.
  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    try {
      const session = await this.supabaseService.getSession();
      await this.refreshFromSession(session);
    } catch {
      this.handleUnavailable();
    }
  }

  isAuthenticated(): boolean {
    return this.currentUser$.value !== null;
  }

  setCurrentUser(profile: UserProfile | null): void {
    this.currentUser$.next(profile);
  }

  private async refreshFromSession(session: Session | null): Promise<void> {
    if (!session) {
      this.currentUser$.next(null);
      return;
    }

    try {
      const profile = await this.supabaseService.getProfile(session.user.id);
      this.currentUser$.next(profile);
    } catch {
      this.handleUnavailable();
    }
  }

  private handleUnavailable(): void {
    // eslint-disable-next-line no-console -- dev diagnostic only
    console.warn('Authentication server unreachable.');
    this.currentUser$.next(null);
  }
}
