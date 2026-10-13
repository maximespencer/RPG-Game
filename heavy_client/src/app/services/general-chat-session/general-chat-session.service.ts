import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject, Observable, Subscription } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class GeneralChatSessionService {
  readonly username$: Observable<string | null>;
  readonly isJoined$: Observable<boolean>;

  private readonly usernameSubject = new BehaviorSubject<string | null>(null);
  private readonly isJoinedSubject = new BehaviorSubject<boolean>(false);
  private channelSubscriptions?: Subscription;
  private authVersion = 0;

  constructor(
    private readonly authStateService: AuthStateService,
    private readonly supabaseService: SupabaseService,
    private readonly chatboxSocketService: ChatboxSocketService,
    private readonly sessionPresenceService: SessionPresenceService,
    private readonly router: Router
  ) {
    this.username$ = this.usernameSubject.asObservable();
    this.isJoined$ = this.isJoinedSubject.asObservable();
    this.authStateService.currentUser$.subscribe((user) => this.handleAuthChange(user));
  }

  private handleAuthChange(user: UserProfile | null): void {
    this.authVersion++;
    this.channelSubscriptions?.unsubscribe();
    this.channelSubscriptions = undefined;

    if (!user) {
      this.usernameSubject.next(null);
      this.isJoinedSubject.next(false);
      this.sessionPresenceService.close();
      return;
    }

    this.usernameSubject.next(user.username);

    this.channelSubscriptions = new Subscription();
    this.channelSubscriptions.add(this.chatboxSocketService.onGeneralChannelJoined().subscribe(() => this.isJoinedSubject.next(true)));
    this.channelSubscriptions.add(this.chatboxSocketService.onGeneralChannelJoinRejected().subscribe(() => this.isJoinedSubject.next(false)));
    this.channelSubscriptions.add(this.sessionPresenceService.ended$.subscribe((message) => void this.endSession(message)));
    // A reconnection lands on a new server-side socket that is in no room: presence re-registers it,
    // and the channel has to be rejoined on top.
    this.channelSubscriptions.add(this.sessionPresenceService.reconnected$.subscribe(() => void this.joinGeneralChannel()));

    void this.joinGeneralChannel();
  }

  private async endSession(message: AuthMessages): Promise<void> {
    try {
      await this.supabaseService.signOut();
    } catch {
      // The local tokens are cleared regardless; the account is already someone else's.
    }

    this.authStateService.setCurrentUser(null);
    this.router.navigate(['/welcome'], { state: { toast: message, toastType: AlertType.Warning } });
  }

  private async joinGeneralChannel(): Promise<void> {
    const version = this.authVersion;
    try {
      const session = await this.supabaseService.getSession();
      // A delayed token read must not recreate the socket after logout or speak for a new account.
      if (!session || version !== this.authVersion || !this.usernameSubject.value) return;
      this.chatboxSocketService.joinGeneralChannel(session.access_token);
    } catch {
      if (version === this.authVersion) this.isJoinedSubject.next(false);
    }
  }
}
