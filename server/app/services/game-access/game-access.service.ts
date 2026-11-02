import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { GameAccess } from '@common/enums/game-access.enum';
import { Game } from '@common/interfaces/game.interface';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
import { BlocksService } from '@app/services/blocks/blocks.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { Socket } from 'socket.io';
import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';

const BLOCK_CONSENT_TTL_MS = 300_000;

@Injectable()
export class GameAccessService {
    constructor(
        private readonly roomsService: RoomsService,
        private readonly friendshipsService: FriendshipsService,
        private readonly blocks: BlocksService,
        private readonly statistics: UserStatisticsService,
    ) {}

    // A selection check never joins a channel, reserves a seat or charges a fee.
    async checkEntry(client: Socket, data: { roomId: string; blockWarningToken?: string }): Promise<void> {
        if (!client.data?.userId) return this.denyEntry(client, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);
        const game = this.roomsService.findGameByRoomId(data?.roomId);
        if (!game) return this.denyEntry(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
        if (!data.blockWarningToken) {
            delete client.data.blockConsent;
            delete client.data.blockChallenge;
        }
        try {
            if (!(await this.canAccess(game, client.data.userId))) {
                if (await this.blockedFrom(game, client.data.userId)) {
                    return this.denyEntry(client, SocketErrorCode.BLOCKED_ACCESS_DENIED, 'join.blockedDenied' as Messages);
                }
                return this.denyEntry(client, SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED, Messages.FriendsOnlyAccessDenied);
            }
            if (await this.warnBeforeEntry(client, game, WaitingRoomEvents.CheckGameEntry, data)) return;
            if (this.roomsService.findGameByRoomId(data.roomId) !== game) {
                return this.denyEntry(client, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
            }
            client.emit(WaitingRoomEvents.GameEntryChecked, { roomId: game.roomId });
        } catch {
            this.denyEntry(client, SocketErrorCode.SERVER_ERROR, 'alert.unknownError' as Messages);
        }
    }

    private denyEntry(client: Socket, code: SocketErrorCode, message: string): void {
        client.emit(WaitingRoomEvents.Error, { code, message });
    }

    async canAccess(game: Game, userId: string): Promise<boolean> {
        if (!game || !userId) return false;
        const pairs = await this.blocks.pairs(userId);
        const participants = this.statistics.currentParticipantUserIds(game);
        if (participants.includes(userId)) return true;
        if (pairs.some((p) => p.blockedId === userId && participants.includes(p.blockerId))) return false;
        if (game.access !== GameAccess.FriendsOnly) return true;
        if (!game.organizerUserId) return false;
        if (game.organizerUserId === userId) return true;
        return this.friendshipsService.areFriends(game.organizerUserId, userId);
    }

    async blockedFrom(game: Game, userId: string): Promise<boolean> {
        const participants = this.statistics.currentParticipantUserIds(game);
        return (await this.blocks.pairs(userId)).some((p) => p.blockedId === userId && participants.includes(p.blockerId));
    }

    // Consent is bound to this socket, room and exact block intervals. New blockers
    // or participants invalidate it, even when a character form is already open.
    async warnBeforeEntry(
        client: Socket,
        game: Game,
        event: string,
        data: { roomId: string; blockWarningToken?: string; [key: string]: unknown },
    ): Promise<boolean> {
        const pairs = await this.blocks.pairs(client.data.userId);
        const participants = this.statistics.currentParticipantUserIds(game);
        const fingerprint = pairs
            .filter((p) => p.blockerId === client.data.userId && participants.includes(p.blockedId))
            .map((p) => p.id)
            .sort()
            .join(',');
        if (!fingerprint) return false;
        const consent = client.data.blockConsent;
        if (consent?.roomId === game.roomId && consent.fingerprint === fingerprint && consent.expires > Date.now()) return false;
        const challenge = client.data.blockChallenge;
        if (
            challenge?.roomId === game.roomId &&
            challenge.fingerprint === fingerprint &&
            challenge.token === data.blockWarningToken &&
            challenge.expires > Date.now()
        ) {
            client.data.blockConsent = challenge;
            delete client.data.blockChallenge;
            return false;
        }
        const token = randomUUID();
        client.data.blockChallenge = { roomId: game.roomId, fingerprint, token, expires: Date.now() + BLOCK_CONSENT_TTL_MS };
        client.emit('blockedUsersWarning', { event, data: { ...data, blockWarningToken: token } });
        return true;
    }

    async getVisibleJoinableGames(userId: string): Promise<JoinableGame[]> {
        const candidates = this.roomsService.listedGames();
        const visibility = await Promise.all(candidates.map((game) => this.canAccess(game, userId)));
        return candidates
            .filter((_, index) => visibility[index])
            .map((game) => ({
                ...game,
                mapImage: this.roomsService.mapImageOf(game.roomId),
                isFull: this.roomsService.isFull(game),
            }));
    }
}
