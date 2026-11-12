import { Injectable, OnDestroy, inject } from '@angular/core';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import {
  ChatAction, ChatState, applyChatEdit, canApplyChatAction, channelState, emptyChannel, emptyChatState, isBlankChatText,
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
import { ChatIdentity } from '@common/interfaces/chat-identity.interface';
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
  private readonly userChannelSubscriptions = new Map<string, Subscription>();
  private nextUserChannelRequestId = 0;
  private latestUserChannelRequestId = 0;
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
    this.subscriptions.add(generalSession.isJoined$.subscribe((generalJoined) => {
      this.update({ generalJoined });
      if (generalJoined && this.userId) {
        this.reloadChatHistory();
        this.requestUserChannels();
      }
    }));
    this.subscriptions.add(activeRoom.roomId$.subscribe((roomId) => {
      this.contextRoomId = roomId;
      this.setRoom(roomId);
    }));
  }

  dispatch(action: ChatAction): void {
    const state = this.state$.value;
    if (!canApplyChatAction(state, action)) return;
    if (action.type === 'dismiss-deleted-channel') {
      this.state$.next(applyChatEdit(state, action));
      return;
    }
    if (action.type === 'send') {
      this.send(action, state);
      return;
    }
    if (action.type === 'draft' && action.text.length > MAX_MESSAGE_LENGTH) return;
    this.state$.next(applyChatEdit(state, action));
    if (action.type === 'select' && action.channel !== 'general' && action.channel !== 'party') this.socket.requestHistory(action.channel);
  }

  listUserChannels(filter = ''): void { this.requestUserChannels(filter); }
  createUserChannel(name: string): void { this.update({ userChannelError: null }); this.socket.createUserChannel(name); }
  joinUserChannel(channelId: string): void { this.socket.joinUserChannel(channelId); }
  leaveUserChannel(channelId: string): void { this.socket.leaveUserChannel(channelId); }
  deleteUserChannel(channelId: string): void { this.socket.deleteUserChannel(channelId); }
  notifyProfileIdentityChanged(): void { this.socket.notifyProfileIdentityChanged(); }
  markRead(channel: string): void {
    const state = this.state$.value;
    if (!state.unread[channel]) return;
    const unread = { ...state.unread };
    delete unread[channel];
    this.update({ unread });
  }

  private send(action: { type: 'draft' | 'send'; channel: string; version: string; text: string }, state: ChatState): void {
    if (action.channel === 'general' && !state.generalJoined) return;
    if (isBlankChatText(action.text) || action.text.length > MAX_MESSAGE_LENGTH) return;
    const roomId = action.channel === 'general' ? GENERAL_CHANNEL_ID : action.channel === 'party' ? state.partyRoomId : action.channel;
    if (!roomId) return;
    this.socket.sendMessage(roomId, {
      sender: action.channel === 'party' ? state.playerName : state.username as string,
      content: action.text.trim(), time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
      senderAvatar: this.avatar, senderNameColor: this.nameColor,
    });
    this.state$.next(applyChatEdit(state, action));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.accountSubscriptions.unsubscribe();
    this.partySubscription?.unsubscribe();
    this.userChannelSubscriptions.forEach((subscription) => subscription.unsubscribe());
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
    this.storage.clearMessageHistory();
    this.socket.resetHistoryVisibility();
    this.historyRetries.clear();
    this.nextUserChannelRequestId = 0;
    this.latestUserChannelRequestId = 0;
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

  private reloadChatHistory(): void {
    this.socket.resetHistoryVisibility();
    this.historyRetries.clear();
    this.storage.clearMessageHistory();
    this.refreshMessages();
    this.update({ unread: {} });
    const state = this.state$.value;
    if (state.generalJoined) this.socket.requestHistory(GENERAL_CHANNEL_ID);
    if (state.partyRoomId) this.socket.requestHistory(state.partyRoomId);
    for (const id of Object.keys(state.user)) this.socket.requestHistory(id);
  }

  private listenToAccount(): void {
    this.accountSubscriptions.add(this.socket.onBlockingChanged().subscribe(() => this.reloadChatHistory()));
    this.accountSubscriptions.add(this.socket.onMessage(GENERAL_CHANNEL_ID).subscribe((message) => {
      this.storage.addMessage(GENERAL_CHANNEL_ID, message);
      this.update({
        general: { ...this.state$.value.general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] },
        unread: this.withUnreadMessage('general', message),
      });
    }));
    this.accountSubscriptions.add(this.socket.onSenderDeleted().subscribe((deletedId) => this.anonymizeSender(deletedId)));
    this.accountSubscriptions.add(this.socket.onIdentityUpdated().subscribe((identity) => this.updateIdentity(identity)));
    this.accountSubscriptions.add(this.socket.onHistoryPage().subscribe((page) => this.applyHistoryPage(page)));
    this.accountSubscriptions.add(this.socket.onHistoryRejected().subscribe((roomId) => this.retryHistory(roomId)));
    this.accountSubscriptions.add(this.socket.onUserChannels().subscribe(({ channels, filter, requestId }) => {
      if (requestId !== undefined && requestId !== this.latestUserChannelRequestId) return;
      this.setUserChannels(channels, filter);
    }));
    this.accountSubscriptions.add(this.socket.onUserChannelChanged().subscribe(() => this.requestUserChannels()));
    this.accountSubscriptions.add(this.socket.onUserChannelDeleted().subscribe((channelId) => this.removeUserChannel(channelId)));
    this.accountSubscriptions.add(this.socket.onUserChannelRejected().subscribe(({ error }) => this.update({ userChannelError: error })));
    this.accountSubscriptions.add(this.socket.onSenderNameColorChanged().subscribe(({ userId, nameColor }) => {
      this.storage.recolorSender(userId, nameColor);
      this.refreshMessages();
    }));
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
    const unread = { ...state.unread };
    delete unread.party;
    if (roomId) {
      this.storage.loadMessages(roomId);
      party.messages = [...this.storage.getMessages(roomId)];
    }
    this.update({
      partyRoomId: roomId,
      playerName: roomId ? sessionStorage.getItem(SessionStorageKeys.PlayerName) || state.username : '',
      party,
      unread,
      activeChannel: 'general',
    });
    if (!roomId) return;
    this.partySubscription = this.socket.onMessage(roomId).subscribe((message) => {
      this.storage.addMessage(roomId, message);
      this.update({
        party: { ...this.state$.value.party, messages: [...this.storage.getMessages(roomId)] },
        unread: this.withUnreadMessage('party', message),
      });
    });
    this.socket.requestHistory(roomId);
  }

  // How this account's messages show it. Equipping another username effect while signed in also
  // repaints its past messages on every client.
  private setSenderLook(user: UserProfile | null): void {
    this.avatar = user ? this.supabase.getProfileAvatarUrl(user) : null;
    const nameColor = user?.nameColor ?? null;
    if (user && user.id === this.userId && nameColor !== this.nameColor) this.socket.notifyNameColorChanged();
    this.nameColor = nameColor;
  }

  private requestGeneralHistoryIfJoined(): void {
    if (this.state$.value.generalJoined) this.socket.requestHistory(GENERAL_CHANNEL_ID);
  }

  private anonymizeSender(userId: string): void {
    this.storage.anonymizeSender(userId);
    this.refreshMessages();
  }

  // After the storage rewrote past messages: shows every channel's messages as stored.
  private refreshMessages(): void {
    const { general, party, partyRoomId, user } = this.state$.value;
    const refreshedUser = Object.fromEntries(Object.entries(user).map(([id, channel]) => [
      id, { ...channel, messages: [...this.storage.getMessages(id)] },
    ]));
    this.update({
      general: { ...general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] },
      party: { ...party, messages: partyRoomId ? [...this.storage.getMessages(partyRoomId)] : party.messages },
      user: refreshedUser,
    });
  }

  private updateIdentity(identity: ChatIdentity): void {
    this.storage.updateSenderIdentity(identity.userId, identity.username, identity.avatar);
    const state = this.state$.value;
    const user = Object.fromEntries(Object.entries(state.user).map(([id, channel]) => [
      id, { ...channel, messages: [...this.storage.getMessages(id)] },
    ]));
    this.update({
      general: { ...state.general, messages: [...this.storage.getMessages(GENERAL_CHANNEL_ID)] },
      party: { ...state.party, messages: state.partyRoomId ? [...this.storage.getMessages(state.partyRoomId)] : state.party.messages },
      user,
      ...(identity.userId === this.userId ? { username: identity.username } : {}),
    });
  }

  private update(changes: Partial<ChatState>): void {
    this.state$.next({ ...this.state$.value, ...changes });
  }

  private applyHistoryPage(page: ChatHistoryPage): void {
    const channel = page.roomId === GENERAL_CHANNEL_ID ? 'general' : page.roomId === this.state$.value.partyRoomId ? 'party'
      : this.state$.value.user[page.roomId] ? page.roomId : null;
    if (!channel) return;
    this.historyRetries.delete(page.roomId);
    // Keep live server messages received while the first database request was in flight.
    const current = channelState(this.state$.value, channel);
    if (!current) return;
    const existing = page.isFirstPage ? current.messages.filter((message) => message.id !== undefined) : current.messages;
    const messages = this.mergeMessages(existing, page.messages);
    this.storage.setMessages(page.roomId, messages);
    if (channel === 'general' || channel === 'party') this.update({ [channel]: { ...current, messages } });
    else this.update({ user: { ...this.state$.value.user, [channel]: { ...current, messages } } });
    if (page.hasMore && page.nextBeforeId !== undefined) this.socket.requestHistory(page.roomId, page.nextBeforeId);
  }

  private retryHistory(roomId: string): void {
    const isCurrent = roomId === GENERAL_CHANNEL_ID
      ? this.state$.value.generalJoined
      : roomId === this.state$.value.partyRoomId || !!this.state$.value.user[roomId];
    if (!roomId || !isCurrent) return;
    const attempts = this.historyRetries.get(roomId) ?? 0;
    if (attempts >= MAX_HISTORY_RETRIES) return;
    this.historyRetries.set(roomId, attempts + 1);
    this.accountSubscriptions.add(timer(HISTORY_RETRY_DELAY_MS).subscribe(() => {
      const stillCurrent = roomId === GENERAL_CHANNEL_ID
        ? this.state$.value.generalJoined
        : roomId === this.state$.value.partyRoomId || !!this.state$.value.user[roomId];
      if (stillCurrent) this.socket.requestHistory(roomId);
    }));
  }

  private setUserChannels(channels: ChatState['userChannels'], filter = ''): void {
    if (filter) {
      const retained = this.state$.value.userChannels
        .filter((channel) => channel.isMember && !channels.some((found) => found.id === channel.id));
      channels = [...retained, ...channels];
    }
    const memberChannels = channels.filter((channel) => channel.isMember);
    const nextUser: ChatState['user'] = {};
    for (const channel of memberChannels) {
      const existing = this.state$.value.user[channel.id] ?? emptyChannel();
      this.storage.loadMessages(channel.id);
      nextUser[channel.id] = { ...existing, messages: [...this.storage.getMessages(channel.id)] };
      if (!this.userChannelSubscriptions.has(channel.id)) {
        const subscription = this.socket.onMessage(channel.id).subscribe((message) => {
          this.storage.addMessage(channel.id, message);
          const current = this.state$.value.user[channel.id];
          if (current) this.update({
            user: { ...this.state$.value.user, [channel.id]: { ...current, messages: [...this.storage.getMessages(channel.id)] } },
            unread: this.withUnreadMessage(channel.id, message),
          });
        });
        this.userChannelSubscriptions.set(channel.id, subscription);
      }
    }
    for (const [id, subscription] of this.userChannelSubscriptions) {
      if (nextUser[id]) continue;
      subscription.unsubscribe();
      this.userChannelSubscriptions.delete(id);
    }
    const activeChannel = this.state$.value.activeChannel;
    const unread = Object.fromEntries(Object.entries(this.state$.value.unread)
      .filter(([id]) => id === 'general' || id === 'party' || !!nextUser[id]));
    this.update({ userChannels: channels, user: nextUser, unread,
      activeChannel: activeChannel === 'general' || activeChannel === 'party' || nextUser[activeChannel] ? activeChannel : 'general',
      userChannelError: null });
  }

  private removeUserChannel(channelId: string): void {
    const state = this.state$.value;
    const channel = state.userChannels.find((entry) => entry.id === channelId && entry.isMember);
    this.userChannelSubscriptions.get(channelId)?.unsubscribe();
    this.userChannelSubscriptions.delete(channelId);
    this.historyRetries.delete(channelId);
    this.storage.clearRoom(channelId);
    const user = { ...state.user };
    const unread = { ...state.unread };
    delete user[channelId];
    delete unread[channelId];
    this.update({
      user,
      unread,
      userChannels: state.userChannels.filter((entry) => entry.id !== channelId),
      activeChannel: state.activeChannel === channelId ? 'general' : state.activeChannel,
      deletedChannels: channel ? [...state.deletedChannels, { id: channel.id, name: channel.name }] : state.deletedChannels,
    });
    this.requestUserChannels();
  }

  private requestUserChannels(filter = ''): void {
    const requestId = ++this.nextUserChannelRequestId;
    this.latestUserChannelRequestId = requestId;
    this.socket.listUserChannels(filter, requestId);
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

  private withUnreadMessage(channel: string, message: ChatMessage): Record<string, number> {
    const unread = this.state$.value.unread;
    if (message.senderId === this.userId) return unread;
    return { ...unread, [channel]: (unread[channel] ?? 0) + 1 };
  }
}
