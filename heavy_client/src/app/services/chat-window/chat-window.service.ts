import { Injectable, OnDestroy } from '@angular/core';
import { ChatWindowCommand } from '@app/interfaces/chat/chat-state';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { BehaviorSubject, Subscription } from 'rxjs';
import { ElectronChatBridgeService } from './electron-chat-bridge.service';

// Owns only the presentation mode; the chat session keeps receiving messages in either mode.
@Injectable({ providedIn: 'root' })
export class ChatWindowService implements OnDestroy {
  readonly detached$ = new BehaviorSubject(false);
  readonly error$ = new BehaviorSubject('');
  private readonly subscriptions = new Subscription();
  private acknowledged?: { clientId: string; sequence: number };
  private opening = false;

  constructor(private readonly session: ChatSessionService, private readonly bridge: ElectronChatBridgeService) {
    this.subscriptions.add(bridge.onMode((detached) => {
      this.opening = false;
      this.detached$.next(detached);
    }));
    this.subscriptions.add(bridge.onCommand((command) => this.handleCommand(command)));
    this.subscriptions.add(session.state$.subscribe((state) => bridge.publish({ state, acknowledged: this.acknowledged })));
  }

  get canDetach(): boolean {
    return this.bridge.canDetach;
  }

  async detach(): Promise<void> {
    if (this.opening || !this.canDetach || !this.session.state$.value.username) return;
    this.opening = true;
    this.error$.next('');
    try {
      if (!await this.bridge.detach()) throw new Error('Window unavailable');
    } catch {
      this.error$.next('Impossible d’ouvrir la fenêtre de clavardage. Réessaie.');
    } finally {
      this.opening = false;
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.bridge.attach();
  }

  private handleCommand(command: ChatWindowCommand): void {
    if (this.acknowledged?.clientId === command.clientId && command.sequence <= this.acknowledged.sequence) return;
    this.acknowledged = { clientId: command.clientId, sequence: command.sequence };
    if (command.action.type === 'attach') {
      this.bridge.attach();
    } else {
      this.session.dispatch(command.action);
    }
    // A rejected action also needs an acknowledgement, so the view drops stale optimistic edits.
    this.bridge.publish({ state: this.session.state$.value, acknowledged: this.acknowledged });
  }
}
