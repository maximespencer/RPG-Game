import { Injectable } from '@angular/core';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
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

  constructor(
    private readonly authStateService: AuthStateService,
    private readonly supabaseService: SupabaseService,
    private readonly chatboxSocketService: ChatboxSocketService,
    private readonly socketClientService: SocketClientService
  ) {
    this.username$ = this.usernameSubject.asObservable();
    this.isJoined$ = this.isJoinedSubject.asObservable();
    this.authStateService.currentUser$.subscribe((user) => this.handleAuthChange(user));
  }

  private handleAuthChange(user: UserProfile | null): void {
    this.channelSubscriptions?.unsubscribe();
    this.channelSubscriptions = undefined;

    if (!user) {
      this.usernameSubject.next(null);
      this.isJoinedSubject.next(false);
      this.socketClientService.disconnect();
      return;
    }

    this.usernameSubject.next(user.username);

    this.channelSubscriptions = new Subscription();
    this.channelSubscriptions.add(this.chatboxSocketService.onGeneralChannelJoined().subscribe(() => this.isJoinedSubject.next(true)));
    this.channelSubscriptions.add(this.chatboxSocketService.onGeneralChannelJoinRejected().subscribe(() => this.isJoinedSubject.next(false)));

    void this.joinGeneralChannel();
  }

  private async joinGeneralChannel(): Promise<void> {
    const session = await this.supabaseService.getSession();
    if (!session) return;

    this.chatboxSocketService.joinGeneralChannel(session.access_token);
  }
}
