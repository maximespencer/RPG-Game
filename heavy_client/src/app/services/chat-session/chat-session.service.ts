import { Injectable, OnDestroy, inject } from '@angular/core';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import {
  ChatAction, ChatState, applyChatEdit, canApplyChatAction, emptyChannel, emptyChatState, isBlankChatText,
} from '@app/interfaces/chat/chat-state';
import { ActiveGameRoomService } from '@app/services/active-game-room/active-game-room.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { ChatboxStateService } from '@app/services/chatbox-state/chatbox-state.service';
import { GeneralChatSessionService } from '@app/services/general-chat-session/general-chat-session.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { ChatHistoryPage } from '@common/interfaces/chat-history.interface';
import { BehaviorSubject, Subscription, timer } from 'rxjs';

const HISTORY_RETRY_DELAY_MS = 250;
const MAX_HISTORY_RETRIES = 4;

// Only the main application instantiates this service. Components and Electron never own a socket.
@Injectable({ providedIn: 'root' })
export class ChatSessionService implements OnDestroy {
  readonly state$ = new BehaviorSubject<ChatState>(emptyChatState());
  private readonly subscriptions = new Subscription();
  private readonly historyRetries = new Map<string, number>();
  private accountSubscriptions = new Subscription();
  private partySubscription?: Subscription;
  private userId: string | null = null;
  private avatar: string | null = null;
  private readonly supabase = inject(SupabaseService);
  private contextRoomId: string | null = null;

  constructor(
    auth: AuthStateService,
    generalSession: GeneralChatSessionService,
    activeRoom: ActiveGameRoomService,
    private readonly socket: ChatboxSocketService,
    private readonly storage: ChatboxStateService,
  ) {
    this.subscriptions.add(auth.currentUser$.subscribe((user) => this.setUser(user)));
    this.subscriptions.add(generalSession.isJoined$.subscribe((generalJoined) => {
      this.update({ generalJoined });
      if (generalJoined && this.userId) this.socket.requestHistory(GENERAL_CHANNEL_ID);
    }));
    this.subscriptions.add(activeRoom.roomId$.subscribe((roomId) => {
      this.contextRoomId = roomId;
      this.setRoom(roomId);
    }));
  }

  dispatch(action: ChatAction): void {
    const state = this.state$.value;
    if (!canApplyChatAction(state, action)) return;
    if (action.type === 'send') {
      if (action.channel === 'general' && !state.generalJoined) return;
      if (isBlankChatText(action.text) || action.text.length > MAX_MESSAGE_LENGTH) return;
      const roomId = action.channel === 'general' ? GENERAL_CHANNEL_ID : state.partyRoomId;
      if (!roomId) return;
      this.socket.sendMessage(roomId, {
        sender: action.channel === 'general' ? state.username as string : state.playerName,
        content: action.text.trim(),
        time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
        senderAvatar: this.avatar,
      });
      // The server echo is the sole source of messages; never append an optimistic duplicate.
      this.update({ [action.channel]: { ...state[action.channel], draft: '' } });
      return;
    }
    if (action.type === 'draft' && action.text.length > MAX_MESSAGE_LENGTH) return;
    this.state$.next(applyChatEdit(state, action));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.accountSubscriptions.unsubscribe();
    this.partySubscription?.unsubscribe();
  }

  private setUser(user: UserProfile | null): void {
    this.setAvatar(user);
    if (user?.id === this.userId) {
      this.update({ username: user.username });
      return;
    }
    if (!user && !this.userId) return;
    if (this.userId) this.contextRoomId = null;
    this.accountSubscriptions.unsubscribe();
    this.accountSubscriptions = new Subscription();
    this.partySubscription?.unsubscribe();
    this.storage.setAccount(user?.id ?? null);
    this.historyRetries.clear();
    this.userId = user?.id ?? null;
    const state = emptyChatState();
    state.username = user?.username ?? null;
    if (user) {
      this.storage.loadMessages(GENERAL_CHANNEL_ID);
      state.general.messages = [...this.storage.getMessages(GENERAL_CHANNEL_ID)];
    }
    this.state$.next(state);
    if (!user) return;
    this.accountSubscriptions.add(this.socket.onMessage(GENERAL_CHANNEL_ID).subscribe((message) => {
      this.storage.addMessage(GENERAL_CHANNEL_ID, message);
      this.update({ general: { ...this.state$.value.general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] } });
    }));
    this.accountSubscriptions.add(this.socket.onSenderDeleted().subscribe((deletedId) => this.anonymizeSender(deletedId)));
    this.accountSubscriptions.add(this.socket.onHistoryPage().subscribe((page) => this.applyHistoryPage(page)));
    this.accountSubscriptions.add(this.socket.onHistoryRejected().subscribe((roomId) => this.retryHistory(roomId)));
    this.accountSubscriptions.add(this.socket.onPartyAccessLost().subscribe(() => {
      this.contextRoomId = null;
      this.setRoom(null);
    }));
    this.setRoom(this.contextRoomId);
    this.requestGeneralHistoryIfJoined();
  }

  private setRoom(roomId: string | null): void {
    const state = this.state$.value;
    if (roomId === state.partyRoomId || !state.username) return;
    this.partySubscription?.unsubscribe();
    if (state.partyRoomId) {
      this.historyRetries.delete(state.partyRoomId);
      this.socket.leaveGameChannel(state.partyRoomId);
      this.storage.clearRoom(state.partyRoomId);
    }
    const party = emptyChannel();
    if (roomId) {
      this.storage.loadMessages(roomId);
      party.messages = [...this.storage.getMessages(roomId)];
    }
    this.update({
      partyRoomId: roomId,
      playerName: roomId ? sessionStorage.getItem(SessionStorageKeys.PlayerName) || state.username : '',
      party,
      activeChannel: 'general',
    });
    if (!roomId) return;
    this.partySubscription = this.socket.onMessage(roomId).subscribe((message) => {
      this.storage.addMessage(roomId, message);
      this.update({ party: { ...this.state$.value.party, messages: [...this.storage.getMessages(roomId)] } });
    });
    this.socket.requestHistory(roomId);
  }

  private setAvatar(user: UserProfile | null): void {
    this.avatar = user ? this.supabase.getProfileAvatarUrl(user) : null;
  }

  private requestGeneralHistoryIfJoined(): void {
    if (this.state$.value.generalJoined) this.socket.requestHistory(GENERAL_CHANNEL_ID);
  }

  private anonymizeSender(userId: string): void {
    this.storage.anonymizeSender(userId);
    const { general, party, partyRoomId } = this.state$.value;
    this.update({
      general: { ...general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] },
      party: { ...party, messages: partyRoomId ? [...this.storage.getMessages(partyRoomId)] : party.messages },
    });
  }

  private update(changes: Partial<ChatState>): void {
    this.state$.next({ ...this.state$.value, ...changes });
  }

  private applyHistoryPage(page: ChatHistoryPage): void {
    const channel = page.roomId === GENERAL_CHANNEL_ID ? 'general' : page.roomId === this.state$.value.partyRoomId ? 'party' : null;
    if (!channel) return;
    this.historyRetries.delete(page.roomId);
    // Keep live server messages received while the first database request was in flight.
    const existing = page.isFirstPage
      ? this.state$.value[channel].messages.filter((message) => message.id !== undefined)
      : this.state$.value[channel].messages;
    const messages = this.mergeMessages(existing, page.messages);
    this.storage.setMessages(page.roomId, messages);
    this.update({ [channel]: { ...this.state$.value[channel], messages } });
    if (page.hasMore && page.nextBeforeId !== undefined) this.socket.requestHistory(page.roomId, page.nextBeforeId);
  }

  private retryHistory(roomId: string): void {
    const isCurrent = roomId === GENERAL_CHANNEL_ID
      ? this.state$.value.generalJoined
      : roomId === this.state$.value.partyRoomId;
    if (!roomId || !isCurrent) return;
    const attempts = this.historyRetries.get(roomId) ?? 0;
    if (attempts >= MAX_HISTORY_RETRIES) return;
    this.historyRetries.set(roomId, attempts + 1);
    this.accountSubscriptions.add(timer(HISTORY_RETRY_DELAY_MS).subscribe(() => {
      const stillCurrent = roomId === GENERAL_CHANNEL_ID
        ? this.state$.value.generalJoined
        : roomId === this.state$.value.partyRoomId;
      if (stillCurrent) this.socket.requestHistory(roomId);
    }));
  }

  private mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
    const byId = new Map<number, ChatMessage>();
    const legacy: ChatMessage[] = [];
    for (const message of [...existing, ...incoming]) {
      if (message.id === undefined) legacy.push(message);
      else byId.set(message.id, message);
    }
    return [...legacy, ...[...byId.values()].sort((a, b) => (a.id as number) - (b.id as number))];
  }
}
