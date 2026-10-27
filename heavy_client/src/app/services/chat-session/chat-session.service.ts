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
import { BehaviorSubject, Subscription } from 'rxjs';

// Only the main application instantiates this service. Components and Electron never own a socket.
@Injectable({ providedIn: 'root' })
export class ChatSessionService implements OnDestroy {
  readonly state$ = new BehaviorSubject<ChatState>(emptyChatState());
  private readonly subscriptions = new Subscription();
  private accountSubscriptions = new Subscription();
  private partySubscription?: Subscription;
  private userId: string | null = null;
  private avatar: string | null = null;
  private nameColor: string | null = null;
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
    this.subscriptions.add(generalSession.isJoined$.subscribe((generalJoined) => this.update({ generalJoined })));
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
        senderNameColor: this.nameColor,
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
    this.setSenderLook(user);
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
    this.userId = user?.id ?? null;
    const state = emptyChatState();
    state.userId = this.userId;
    state.username = user?.username ?? null;
    if (user) {
      this.storage.loadMessages(GENERAL_CHANNEL_ID);
      state.general.messages = [...this.storage.getMessages(GENERAL_CHANNEL_ID)];
    }
    this.state$.next(state);
    if (!user) return;
    this.listenToAccount();
    this.setRoom(this.contextRoomId);
  }

  private listenToAccount(): void {
    this.accountSubscriptions.add(this.socket.onMessage(GENERAL_CHANNEL_ID).subscribe((message) => {
      this.storage.addMessage(GENERAL_CHANNEL_ID, message);
      this.update({ general: { ...this.state$.value.general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] } });
    }));
    this.accountSubscriptions.add(this.socket.onSenderDeleted().subscribe((deletedId) => {
      this.storage.anonymizeSender(deletedId);
      this.refreshMessages();
    }));
    this.accountSubscriptions.add(this.socket.onSenderNameColorChanged().subscribe(({ userId, nameColor }) => {
      this.storage.recolorSender(userId, nameColor);
      this.refreshMessages();
    }));
    this.accountSubscriptions.add(this.socket.onPartyAccessLost().subscribe(() => {
      this.contextRoomId = null;
      this.setRoom(null);
    }));
  }

  private setRoom(roomId: string | null): void {
    const state = this.state$.value;
    if (roomId === state.partyRoomId || !state.username) return;
    this.partySubscription?.unsubscribe();
    if (state.partyRoomId) this.storage.clearRoom(state.partyRoomId);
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
  }

  // How this account's messages show it. Equipping another username effect while signed in also
  // repaints its past messages on every client.
  private setSenderLook(user: UserProfile | null): void {
    this.avatar = user ? this.supabase.getProfileAvatarUrl(user) : null;
    const nameColor = user?.nameColor ?? null;
    if (user && user.id === this.userId && nameColor !== this.nameColor) this.socket.notifyNameColorChanged();
    this.nameColor = nameColor;
  }

  // After the storage rewrote past messages: shows every channel's messages as stored.
  private refreshMessages(): void {
    const { general, party, partyRoomId } = this.state$.value;
    this.update({
      general: { ...general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] },
      party: { ...party, messages: partyRoomId ? [...this.storage.getMessages(partyRoomId)] : party.messages },
    });
  }

  private update(changes: Partial<ChatState>): void {
    this.state$.next({ ...this.state$.value, ...changes });
  }
}
