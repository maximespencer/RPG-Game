import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { FriendsChangedPayload } from '@common/interfaces/friends/friends.interface';
import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { COMBAT_DATA_LENGTH } from '@common/constants/consts';
import { JournalMessage } from '@common/constants/journal-log-message.consts';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { ChatBroadcast } from '@common/interfaces/chat-broadcast.interface';
import { ChatHistoryPage } from '@common/interfaces/chat-history.interface';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { UserChatChannel, UserChatChannelRejected, UserChatChannelsResult } from '@common/interfaces/user-chat-channel.interface';
import { ChatIdentity } from '@common/interfaces/chat-identity.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { JournalLog } from '@common/interfaces/journal-log.interface';
import { merge, Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';

@Injectable({
    providedIn: 'root',
})
export class ChatboxSocketService {
    private historyVersion = 0;

    constructor(private readonly socketClientService: SocketClientService) {}

    sendMessage(roomId: string, message: ChatMessage): void {
        this.socketClientService.send(ChatEvents.SendMessage, { roomId, message });
    }

    onPartyAccessLost(): Observable<unknown> {
        return merge(
            this.socketClientService.onObservable(WaitingRoomEvents.KickedPlayer),
            this.socketClientService.onObservable(WaitingRoomEvents.OrganizerLeft),
            this.socketClientService.onObservable(GameEvents.GameTerminated),
        );
    }

    onMessage(roomId: string): Observable<ChatMessage> {
        return this.socketClientService.onObservable<ChatBroadcast>(ChatEvents.ReceiveMessage).pipe(
            filter((broadcast) => broadcast.roomId === roomId),
            map((broadcast) => ChatboxSocketService.withLocalTime(broadcast.message))
        );
    }

    onBlockingChanged(): Observable<FriendsChangedPayload> {
        return this.socketClientService.onObservable<FriendsChangedPayload>(FRIENDS_CHANGED_EVENT).pipe(
            filter((change) => change.kind === 'blockingChanged'),
        );
    }

    resetHistoryVisibility(): void {
        this.historyVersion++;
    }

    requestHistory(roomId: string, beforeId?: number): void {
        this.socketClientService.send(ChatEvents.GetHistory, { roomId, ...(beforeId === undefined ? {} : { beforeId }),
            ...(this.historyVersion === 0 ? {} : { visibilityVersion: this.historyVersion }) });
    }

    leaveGameChannel(roomId: string): void {
        this.socketClientService.send(ChatEvents.LeaveGameChannel, roomId);
    }

    listUserChannels(nameFilter = '', requestId?: number): void {
        this.socketClientService.send(ChatEvents.ListUserChannels, {
            filter: nameFilter,
            ...(requestId === undefined ? {} : { requestId }),
        });
    }

    createUserChannel(name: string): void {
        this.socketClientService.send(ChatEvents.CreateUserChannel, { name });
    }

    joinUserChannel(channelId: string): void {
        this.socketClientService.send(ChatEvents.JoinUserChannel, channelId);
    }

    leaveUserChannel(channelId: string): void {
        this.socketClientService.send(ChatEvents.LeaveUserChannel, channelId);
    }

    deleteUserChannel(channelId: string): void {
        this.socketClientService.send(ChatEvents.DeleteUserChannel, channelId);
    }

    onUserChannels(): Observable<UserChatChannelsResult> {
        return this.socketClientService.onObservable<UserChatChannelsResult>(ChatEvents.UserChannels);
    }

    onUserChannelChanged(): Observable<UserChatChannel | { channelId: string; isMember?: boolean; deleted?: boolean }> {
        return this.socketClientService.onObservable(ChatEvents.UserChannelChanged);
    }

    onUserChannelDeleted(): Observable<string> {
        return this.socketClientService
            .onObservable<{ channelId: string }>(ChatEvents.UserChannelDeleted)
            .pipe(map(({ channelId }) => channelId));
    }

    onUserChannelRejected(): Observable<UserChatChannelRejected> {
        return this.socketClientService.onObservable<UserChatChannelRejected>(ChatEvents.UserChannelRejected);
    }

    onHistoryPage(): Observable<ChatHistoryPage> {
        return this.socketClientService.onObservable<ChatHistoryPage>(ChatEvents.HistoryPage).pipe(
            filter((page) => (page.visibilityVersion ?? 0) === this.historyVersion),
            map((page) => ({ ...page, messages: page.messages.map((message) => ChatboxSocketService.withLocalTime(message)) })),
        );
    }

    onHistoryRejected(): Observable<string> {
        return this.socketClientService
            .onObservable<{ roomId?: string }>(ChatEvents.HistoryRejected)
            .pipe(map(({ roomId }) => roomId ?? ''));
    }

    onSenderDeleted(): Observable<string> {
        return this.socketClientService.onObservable<{ userId: string }>(ChatEvents.SenderDeleted).pipe(map(({ userId }) => userId));
    }

    notifyProfileIdentityChanged(): void {
        this.socketClientService.send(ChatEvents.ProfileIdentityChanged);
    }

    onIdentityUpdated(): Observable<ChatIdentity> {
        return this.socketClientService.onObservable<ChatIdentity>(ChatEvents.IdentityUpdated);
    }

    // After equipping another username effect: the server repaints this account's messages everywhere.
    notifyNameColorChanged(): void {
        this.socketClientService.send(ChatEvents.NameColorChanged);
    }

    onSenderNameColorChanged(): Observable<{ userId: string; nameColor: string | null }> {
        return this.socketClientService.onObservable<{ userId: string; nameColor: string | null }>(ChatEvents.SenderNameColorChanged);
    }

    joinGeneralChannel(accessToken: string): void {
        this.socketClientService.send(ChatEvents.JoinGeneralChannel, { accessToken });
    }

    onGeneralChannelJoined(): Observable<void> {
        return this.socketClientService.onObservable<void>(ChatEvents.GeneralChannelJoined);
    }

    onGeneralChannelJoinRejected(): Observable<void> {
        return this.socketClientService.onObservable<void>(ChatEvents.GeneralChannelJoinRejected);
    }

    onLog(): Observable<JournalLog> {
        return this.socketClientService.onObservable<{
            mentionedPlayers: string[];
            type: LogType;
            globalType: LogType;
            data?: string[];
            combatReport?: CombatRoundReport;
        }>(ChatEvents.SendLog).pipe(
            map(({ mentionedPlayers, type, globalType, data, combatReport }) => {
                return {
                    visibleTo: type === LogType.CombatResult ? mentionedPlayers : ['all'],
                    mentionedPlayers,
                    content: this.formatLog(mentionedPlayers, type, globalType, data, combatReport),
                    messageType: globalType,
                    time: ChatboxSocketService.localTime(),
                } as JournalLog;
            })
        );
    }

    private formatLog(mentionedPlayers: string[], type: LogType, globalType: LogType, data?: string[], combatReport?: CombatRoundReport): string {
        let message = JournalMessage[type];
        const hasPlayers = mentionedPlayers?.length > 0;
        const isGameOrActionLog =
            globalType === LogType.GameLog || globalType === LogType.ActionLog;

        if (hasPlayers && isGameOrActionLog) {
            if (type === LogType.FlagTransfered) {
                message = message.replace('{playerOne}', mentionedPlayers[0]);
                message = message.replace('{playerTwo}', mentionedPlayers[1]);
            }
            else {
                message = message.replace('{player}', mentionedPlayers[0]);
                if (data && data.length) {
                    if (type === LogType.Teleportation) {
                        message = message.replace('{from}', data[0]).replace('{to}', data[1]);
                    }
                    if (type === LogType.GameEnd) {
                        message = message.replace('{players}', data[0]);
                    }
                }
            }

        }
        const isCombatLog = globalType === LogType.CombatLog;
        if (mentionedPlayers?.length === 2 && isCombatLog) {
            message = message.replace('{playerOne}', mentionedPlayers[0]).replace('{playerTwo}', mentionedPlayers[1]);

            if (type === LogType.CombatResult) {
                message = this.refactorCombatResultLog(mentionedPlayers, message, data, combatReport);
            }

        }
        return message;
    }

    private refactorCombatResultLog(mentionedPlayers: string[], message: string, data?: string[], combatReport?: CombatRoundReport): string {
        if (combatReport && data && data?.length >= COMBAT_DATA_LENGTH) {
            message = message.replace('{playerOne}', mentionedPlayers[0])
                .replace('{playerTwo}', mentionedPlayers[1])
                .replace('{p1RollAtk}', combatReport.attackerAttackRoll.toString())
                .replace('{p2RollDef}', combatReport.defenderDefenseRoll.toString())
                .replace('{result1}', combatReport.damageToDefender.toString())
                .replace('{p2RollAtk}', combatReport.defenderAttackRoll.toString())
                .replace('{p1RollDef}', combatReport.attackerDefenseRoll.toString())
                .replace('{result2}', combatReport.damageToAttacker.toString())
                .replace('{p1BonusAtk}', data[0].toString())
                .replace('{p2BonusDef}', data[3].toString())
                .replace('{p2BonusAtk}', data[1].toString())
                .replace('{p1BonusDef}', data[2].toString());
        }
        return message;
    }

    private static localTime(): string {
        return new Date().toLocaleTimeString('en-GB', { hour12: false });
    }

    private static withLocalTime(message: ChatMessage): ChatMessage {
        const created = message.createdAt ? new Date(message.createdAt) : null;
        return {
            ...message,
            time: created && !Number.isNaN(created.getTime())
                ? created.toLocaleTimeString('en-GB', { hour12: false })
                : ChatboxSocketService.localTime(),
        };
    }
}
