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
  private refreshVersion = 0;

  constructor(private readonly supabaseService: SupabaseService) {
    try {
      this.supabaseService.onAuthStateChange().subscribe({
        // SIGNED_IN precedes claim_session. The login page publishes only after success.
        next: ({ event, session }) => {
          if (event !== 'SIGNED_IN') void this.refreshFromSession(session);
        },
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
    this.refreshVersion++;
    this.currentUser$.next(profile);
  }

  private async refreshFromSession(session: Session | null): Promise<void> {
    const version = ++this.refreshVersion;
    if (!session) {
      this.currentUser$.next(null);
      return;
    }

    try {
      // With the current schema, isOnline is a presence flag, not proof of session ownership.
      const profile = await this.supabaseService.getProfile(session.user.id);
      if (version === this.refreshVersion) this.currentUser$.next(profile?.isOnline ? profile : null);
    } catch {
      if (version === this.refreshVersion) this.handleUnavailable();
    }
  }

  private handleUnavailable(): void {
    this.refreshVersion++;
    // eslint-disable-next-line no-console -- dev diagnostic only
    console.warn('Authentication server unreachable.');
    this.currentUser$.next(null);
  }
}
