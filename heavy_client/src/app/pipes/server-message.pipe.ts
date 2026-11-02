import { Pipe, PipeTransform } from '@angular/core';
import { Messages } from '@common/enums/waiting-room-message.enum';

// The i18n key of each sentence the server sends as is: the server writes French, the client shows
// the user's language (3.8.1.6).
const SERVER_MESSAGE_KEYS: Record<Messages, string> = {
    [Messages.ServerError]: 'serverMessages.serverError',
    [Messages.ClientConnected]: 'serverMessages.clientConnected',
    [Messages.ClientDisconnected]: 'serverMessages.clientDisconnected',
    [Messages.GameLocked]: 'serverMessages.gameLocked',
    [Messages.InvalidData]: 'serverMessages.invalidData',
    [Messages.GameNotFound]: 'serverMessages.gameNotFound',
    [Messages.NotOrganizer]: 'serverMessages.notOrganizer',
    [Messages.PlayerKicked]: 'serverMessages.playerKicked',
    [Messages.OrganizerLeft]: 'serverMessages.organizerLeft',
    [Messages.MinPlayersRequired]: 'serverMessages.minPlayersRequired',
    [Messages.AvatarNotFound]: 'serverMessages.avatarNotFound',
    [Messages.AvatarNotOwned]: 'serverMessages.avatarNotOwned',
    [Messages.PlayerNotFound]: 'serverMessages.playerNotFound',
    [Messages.CannotKickOrganizer]: 'serverMessages.cannotKickOrganizer',
    [Messages.GameStarted]: 'serverMessages.gameStarted',
    [Messages.AbandonGame]: 'serverMessages.abandonGame',
    [Messages.NoBotAvatarOrNameAvailable]: 'serverMessages.noBotAvatarOrNameAvailable',
    [Messages.NotAuthenticated]: 'serverMessages.notAuthenticated',
    [Messages.FriendsOnlyAccessDenied]: 'serverMessages.friendsOnlyAccessDenied',
    [Messages.AlreadyInWaitingRoom]: 'serverMessages.alreadyInWaitingRoom',
    [Messages.MapUnavailable]: 'serverMessages.mapUnavailable',
    [Messages.DuplicatePlayer]: 'serverMessages.duplicatePlayer',
    [Messages.DropInDropOutLocked]: 'serverMessages.dropInDropOutLocked',
    [Messages.DropInUnavailable]: 'serverMessages.dropInUnavailable',
    [Messages.AlreadyInGame]: 'serverMessages.alreadyInGame',
    [Messages.LastPlayerRemaining]: 'serverMessages.lastPlayerRemaining',
    [Messages.ProfileUnavailable]: 'serverMessages.profileUnavailable',
    [Messages.InvalidEntryFee]: 'serverMessages.invalidEntryFee',
    [Messages.InsufficientFundsForEntry]: 'serverMessages.insufficientFundsForEntry',
    [Messages.EntryFeeFailed]: 'serverMessages.entryFeeFailed',
};

// A server sentence becomes its i18n key; anything else (already a key, or plain text) is left as is.
export const serverMessageKey = (message: string): string => SERVER_MESSAGE_KEYS[message as Messages] ?? message;

// To be chained with the translate pipe, wherever a message may come from the server.
@Pipe({ name: 'serverMessage' })
export class ServerMessagePipe implements PipeTransform {
    transform(message: string | null | undefined): string {
        return message ? serverMessageKey(message) : '';
    }
}
