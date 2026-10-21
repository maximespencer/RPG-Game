import { MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { v4 as uuid } from 'uuid';

export type ChatChannel = 'general' | 'party';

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
}

export type ChatAction =
    | { type: 'select'; channel: ChatChannel; version: string }
    | { type: 'draft' | 'send'; channel: ChatChannel; version: string; text: string };

export interface ChatWindowCommand {
    clientId: string;
    sequence: number;
    action: ChatAction | { type: 'attach' };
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
    };
}

export function canApplyChatAction(state: ChatState, action: ChatAction): boolean {
    return !!state.username && state[action.channel].version === action.version && (action.channel === 'general' || !!state.partyRoomId);
}

export function isBlankChatText(text: string): boolean {
    return /^[\s\u200B-\u200D\uFEFF\u00A0]*$/.test(text);
}

// Also used by the detached view to keep typing responsive while IPC acknowledgements arrive.
export function applyChatEdit(state: ChatState, action: ChatAction): ChatState {
    if (!canApplyChatAction(state, action)) return state;
    if (action.type === 'select') return { ...state, activeChannel: action.channel };
    if (action.type === 'draft') return { ...state, [action.channel]: { ...state[action.channel], draft: action.text } };
    if ((action.channel === 'party' || state.generalJoined) && !isBlankChatText(action.text) && action.text.length <= MAX_MESSAGE_LENGTH) {
        return { ...state, [action.channel]: { ...state[action.channel], draft: '' } };
    }
    return state;
}
