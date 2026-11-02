import { Injectable } from '@angular/core';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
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
  private latestRefresh: Promise<void> = Promise.resolve();
  // Why a stored session was not let back in, kept until the welcome page shows it: without it the
  // user lands on the public page with no idea they were ever signed in.
  private restoreFailure: AuthMessages | null = null;
  // A second click on "Se déconnecter" joins the logout already under way instead of starting one
  // that SupabaseService refuses (it allows one auth operation at a time) and leaves uncaught.
  private logoutInProgress: Promise<void> | null = null;

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly sessionPresenceService: SessionPresenceService,
  ) {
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
      await this.latestRefreshSettled();
    } catch {
      this.handleUnavailable();
    }
  }

  isAuthenticated(): boolean {
    return this.currentUser$.value !== null;
  }

  setCurrentUser(profile: UserProfile | null): void {
    this.refreshVersion++;
    if (profile) this.restoreFailure = null;
    this.currentUser$.next(profile);
  }

  logOut(): Promise<void> {
    this.logoutInProgress ??= (async () => {
      try {
        await this.supabaseService.signOut();
        this.setCurrentUser(null);
      } finally {
        this.logoutInProgress = null;
      }
    })();
    return this.logoutInProgress;
  }

  // One-shot: the message is shown once, not on every later visit to the welcome page.
  takeRestoreFailure(): AuthMessages | null {
    const failure = this.restoreFailure;
    this.restoreFailure = null;
    return failure;
  }

  // On F5, INITIAL_SESSION starts a refresh while initialize()'s is still running; the newer one makes
  // the older return without publishing. Guards await initialize(), so it must wait for the newest
  // one, or it resolves "not authenticated" a moment before the user is published.
  private async latestRefreshSettled(): Promise<void> {
    let awaited: Promise<void>;
    do {
      awaited = this.latestRefresh;
      await awaited;
    } while (awaited !== this.latestRefresh);
  }

  private refreshFromSession(session: Session | null): Promise<void> {
    this.latestRefresh = this.loadSession(session);
    return this.latestRefresh;
  }

  private async loadSession(session: Session | null): Promise<void> {
    const version = ++this.refreshVersion;
    if (!session) {
      this.currentUser$.next(null);
      return;
    }

    try {
      // With the current schema, isOnline is a presence flag, not proof of session ownership.
      const profile = await this.supabaseService.getProfile(session.user.id);
      if (version !== this.refreshVersion) return;
      if (!profile) {
        // The stored login's account was deleted from another device: forget it and say so, instead
        // of an outage that would block every later login (#128).
        if (await this.supabaseService.isAccountDeleted(session.user.id)) {
          if (version !== this.refreshVersion) return;
          // Told before clearing: the SIGNED_OUT that clearing fires starts a newer refresh.
          this.rejectStoredSession(AuthMessages.AccountDeleted);
          await this.supabaseService.clearLocalSession();
          return;
        }
        this.handleUnavailable(AuthMessages.ServiceUnavailable);
        return;
      }
      // The lease ran out while the app was closed or killed: the stored login is over.
      if (!profile.isOnline) {
        this.rejectStoredSession(AuthMessages.SessionExpired);
        return;
      }

      // A restored session is let in on the same terms as a fresh login: only once the server has
      // confirmed it renews the lease. No-op when this login is already registered (token refresh).
      await this.sessionPresenceService.start(session);
      if (version === this.refreshVersion) this.currentUser$.next(profile);
    } catch (error) {
      if (version === this.refreshVersion) this.handleUnavailable(AuthStateService.failureOf(error));
    }
  }

  // Only the session presence service's own messages are specific enough to show; anything else
  // (a Supabase outage, an unexpected throw) reads as the service being unavailable.
  private static failureOf(error: unknown): AuthMessages {
    const message = (error as Error)?.message;
    return message === AuthMessages.ServerUnreachable || message === AuthMessages.SessionNotConfirmed ? message : AuthMessages.ServiceUnavailable;
  }

  private rejectStoredSession(failure: AuthMessages): void {
    this.restoreFailure = failure;
    this.currentUser$.next(null);
  }

  private handleUnavailable(failure?: AuthMessages): void {
    this.refreshVersion++;
    // eslint-disable-next-line no-console -- dev diagnostic only
    console.warn('Authentication server unreachable.');
    if (failure) this.restoreFailure = failure;
    this.currentUser$.next(null);
  }
}
