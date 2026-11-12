import { MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { UserChatChannel, UserChatChannelError } from '@common/interfaces/user-chat-channel.interface';
import { v4 as uuid } from 'uuid';

export type ChatChannel = 'general' | 'party' | string;

export interface ChannelState {
    // Changes when access is lost, even if the same room is joined again later.
    version: string;
    messages: ChatMessage[];
    draft: string;
}

export interface ChatState {
    // Tells the account's own messages apart from others': names can change, ids cannot.
    userId: string | null;
    username: string | null;
    playerName: string;
    generalJoined: boolean;
    partyRoomId: string | null;
    activeChannel: ChatChannel;
    general: ChannelState;
    party: ChannelState;
    userChannels: UserChatChannel[];
    user: Record<string, ChannelState>;
    unread: Record<string, number>;
    userChannelError: UserChatChannelError | null;
    deletedChannels: { id: string; name: string }[];
}

export type ChatAction =
    | { type: 'dismiss-deleted-channel'; channelId: string }
    | { type: 'select'; channel: ChatChannel; version: string }
    | { type: 'draft' | 'send'; channel: ChatChannel; version: string; text: string };

export interface ChatChannelCommand {
    action: 'list' | 'create' | 'join' | 'leave' | 'delete';
    value: string;
}

export interface ChatWindowCommand {
    clientId: string;
    sequence: number;
    action: ChatAction | { type: 'attach' } | ({ type: 'manage' } & ChatChannelCommand);
}

export interface ChatWindowSnapshot {
    state: ChatState;
    preferences: { language: LanguageEnum; theme: ThemeEnum };
    acknowledged?: { clientId: string; sequence: number };
}

export function emptyChannel(): ChannelState {
    return { version: uuid(), messages: [], draft: '' };
}

export function emptyChatState(): ChatState {
    return {
        userId: null,
        username: null,
        playerName: '',
        generalJoined: false,
        partyRoomId: null,
        activeChannel: 'general',
        general: emptyChannel(),
        party: emptyChannel(),
        userChannels: [],
        user: {},
        unread: {},
        userChannelError: null,
        deletedChannels: [],
    };
}

export function channelState(state: ChatState, channel: ChatChannel): ChannelState | undefined {
    if (channel === 'general' || channel === 'party') return state[channel];
    return state.user[channel];
}

export function canApplyChatAction(state: ChatState, action: ChatAction): boolean {
    if (action.type === 'dismiss-deleted-channel')
        return !!state.username && state.deletedChannels.some((channel) => channel.id === action.channelId);
    return (
        !!state.username &&
        channelState(state, action.channel)?.version === action.version &&
        (action.channel === 'general' || action.channel !== 'party' || !!state.partyRoomId)
    );
}

export function isBlankChatText(text: string): boolean {
    return /^[\s\u200B-\u200D\uFEFF\u00A0]*$/.test(text);
}

// Also used by the detached view to keep typing responsive while IPC acknowledgements arrive.
export function applyChatEdit(state: ChatState, action: ChatAction): ChatState {
    if (!canApplyChatAction(state, action)) return state;
    if (action.type === 'dismiss-deleted-channel') {
        return { ...state, deletedChannels: state.deletedChannels.filter((channel) => channel.id !== action.channelId) };
    }
    if (action.type === 'select') {
        const unread = { ...state.unread };
        delete unread[action.channel];
        return { ...state, activeChannel: action.channel, unread };
    }
    const current = channelState(state, action.channel);
    if (!current) return state;
    if (action.type === 'draft') {
        if (action.channel === 'general' || action.channel === 'party') return { ...state, [action.channel]: { ...current, draft: action.text } };
        return { ...state, user: { ...state.user, [action.channel]: { ...current, draft: action.text } } };
    }
    if ((action.channel !== 'general' || state.generalJoined) && !isBlankChatText(action.text) && action.text.length <= MAX_MESSAGE_LENGTH) {
        if (action.channel === 'general' || action.channel === 'party') return { ...state, [action.channel]: { ...current, draft: '' } };
        return { ...state, user: { ...state.user, [action.channel]: { ...current, draft: '' } } };
    }
    return state;
}
