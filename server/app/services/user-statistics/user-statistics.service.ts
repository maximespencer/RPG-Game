import { GameParticipantIdentity } from '@app/interfaces/game-participant-identity.interface';
import { UserGameModeStatisticsDto, UserStatisticsGameMode } from '@app/model/dto/user-statistics/user-statistics.dto';
import { UserStatisticsRepository } from '@app/services/user-statistics/user-statistics.repository';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { GameType } from '@common/enums/game-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';

const MILLISECONDS_PER_SECOND = 1000;

export const mapGameTypeToStatisticsMode = (gameType: GameType): UserStatisticsGameMode => {
    switch (gameType) {
        case GameType.Classic:
            return 'classic';
        case GameType.Ctf:
            return 'ctf';
        default:
            throw new BadRequestException('Mode de jeu non pris en charge');
    }
};

@Injectable()
export class UserStatisticsService {
    private readonly logger = new Logger(UserStatisticsService.name);
    private readonly participantRegistry = new Map<string, Map<string, GameParticipantIdentity>>();
    private readonly startedParticipants = new Map<string, Map<string, GameParticipantIdentity>>();
    private readonly startedAt = new Map<string, Date>();
    private readonly inFlightCompletions = new Map<string, Promise<void>>();
    // Rooms already paid: retrying a failed save of the statistics must not pay anyone twice.
    private readonly rewardedRooms = new Set<string>();

    constructor(
        private readonly repository: UserStatisticsRepository,
        private readonly walletService: WalletService,
        private readonly entryFeeService: EntryFeeService,
    ) {}

    registerParticipant(roomId: string, userId: string, playerId: string, socketId: string): void {
        const participants = this.participantRegistry.get(roomId) ?? new Map<string, GameParticipantIdentity>();

        if (participants.has(userId)) {
            throw new ConflictException('Ce compte participe déjà à cette partie');
        }

        if ([...participants.values()].some((participant) => participant.playerId === playerId)) {
            throw new ConflictException('Cet identifiant de joueur est déjà utilisé dans cette partie');
        }

        participants.set(userId, {
            userId,
            playerId,
            currentSocketId: socketId,
            isConnected: true,
            hasAbandoned: false,
        });
        this.participantRegistry.set(roomId, participants);
    }

    currentParticipantUserIds(game: Game): string[] {
        const players = new Set(game.players.filter((p) => !p.isVirtual).map((p) => p.playerId));
        return [...(this.participantRegistry.get(game.roomId)?.values() ?? [])]
            .filter((p) => players.has(p.playerId) && !p.hasAbandoned).map((p) => p.userId);
    }

    hasParticipant(roomId: string, userId: string): boolean {
        return this.participantRegistry.get(roomId)?.has(userId) ?? false;
    }

    removeWaitingParticipant(roomId: string, playerId: string): void {
        if (this.startedAt.has(roomId)) {
            return;
        }

        const participants = this.participantRegistry.get(roomId);
        const participant = [...(participants?.entries() ?? [])].find(([, identity]) => identity.playerId === playerId);
        if (!participant) {
            return;
        }

        participants.delete(participant[0]);
        if (participants.size === 0) {
            this.participantRegistry.delete(roomId);
        }
    }

    markParticipantAbandoned(roomId: string, userId: string): void {
        const participant = this.participantRegistry.get(roomId)?.get(userId);
        if (participant) {
            participant.hasAbandoned = true;
        }
    }

    /**
     * Counts a player seated after the start (drop-in) in the game's results like any other player, or,
     * for one coming back after a drop-out, no longer as having abandoned it.
     */
    joinStartedGame(roomId: string, userId: string, playerId: string, socketId: string): void {
        const started = this.startedParticipants.get(roomId);
        if (!started) {
            return;
        }

        const participants = this.participantRegistry.get(roomId) ?? new Map<string, GameParticipantIdentity>();
        const seated = { playerId, currentSocketId: socketId, isConnected: true, hasAbandoned: false };
        const participant = Object.assign(started.get(userId) ?? participants.get(userId) ?? { userId, ...seated }, seated);

        participants.set(userId, participant);
        this.participantRegistry.set(roomId, participants);
        started.set(userId, participant);
    }

    startGame(game: Game): void {
        if (this.startedAt.has(game.roomId)) {
            throw new ConflictException('Le suivi de cette partie a déjà commencé');
        }

        const playerIdsAtStart = new Set(game.players.filter((player) => !player.isVirtual).map((player) => player.playerId));
        const eligibleParticipants = new Map(
            [...(this.participantRegistry.get(game.roomId)?.entries() ?? [])].filter(
                ([, participant]) => playerIdsAtStart.has(participant.playerId) && !participant.hasAbandoned,
            ),
        );

        this.startedParticipants.set(game.roomId, eligibleParticipants);
        this.startedAt.set(game.roomId, new Date());
    }

    completeGame(game: Game, winnerPlayerIds: string[], endedAt: Date = new Date()): Promise<void> {
        const existingCompletion = this.inFlightCompletions.get(game.roomId);
        if (existingCompletion) {
            return existingCompletion;
        }

        const completion = this.persistCompletedGame(game, winnerPlayerIds, endedAt).finally(() => {
            this.inFlightCompletions.delete(game.roomId);
        });
        this.inFlightCompletions.set(game.roomId, completion);
        return completion;
    }

    /**
     * Ends a game cut short (too few players left): whoever abandoned or dropped out of it without
     * coming back still gets it as a loss, and the last players still in it ([winnerPlayerIds]) a win;
     * it is not counted for anyone else.
     */
    async abortGame(game: Game, winnerPlayerIds: string[] = [], endedAt: Date = new Date()): Promise<void> {
        const winnerPlayerIdSet = new Set(winnerPlayerIds);
        const started = this.startedParticipants.get(game.roomId);
        const counted = new Map(
            [...(started?.entries() ?? [])].filter(
                ([, participant]) => participant.hasAbandoned || winnerPlayerIdSet.has(participant.playerId),
            ),
        );
        if (counted.size === 0 || this.inFlightCompletions.has(game.roomId)) {
            this.cancelGame(game.roomId);
            return;
        }

        this.startedParticipants.set(game.roomId, counted);
        try {
            await this.completeGame(game, winnerPlayerIds, endedAt);
        } catch {
            // Already logged; the game is gone either way, so nothing is left to retry.
            this.clearTracking(game.roomId);
        }
    }

    cancelGame(roomId: string): void {
        if (this.inFlightCompletions.has(roomId)) {
            return;
        }
        this.clearTracking(roomId);
    }

    getStatistics(userId: string): Promise<UserGameModeStatisticsDto[]> {
        return this.repository.getStatistics(userId);
    }

    private async persistCompletedGame(game: Game, winnerPlayerIds: string[], endedAt: Date): Promise<void> {
        const participants = this.startedParticipants.get(game.roomId);
        const startTime = this.startedAt.get(game.roomId);
        if (!participants || !startTime) {
            throw new BadRequestException('Le suivi de cette partie n’a pas été démarré');
        }

        const durationSeconds = Math.floor((endedAt.getTime() - startTime.getTime()) / MILLISECONDS_PER_SECOND);
        if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
            throw new BadRequestException('La durée de la partie est invalide');
        }

        const winnerPlayerIdSet = new Set(winnerPlayerIds);
        const participantUserIds = [...participants.keys()];
        const presentParticipants = [...participants.values()].filter((participant) => !participant.hasAbandoned);
        const winnerUserIds = presentParticipants
            .filter((participant) => winnerPlayerIdSet.has(participant.playerId))
            .map((participant) => participant.userId);

        // Paid before the game-over events go out, so every player already knows what they earned.
        if (!this.rewardedRooms.has(game.roomId)) {
            this.rewardedRooms.add(game.roomId);
            await this.walletService.grantGameRewards({
                roomId: game.roomId,
                gameMode: game.gameMode,
                presentUserIds: presentParticipants.map((participant) => participant.userId),
                winnerUserIds: new Set(winnerUserIds),
                entryFeePot: this.entryFeeService.getPot(game.roomId),
            });
        }

        try {
            await this.repository.recordCompletedGame(
                mapGameTypeToStatisticsMode(game.gameMode),
                durationSeconds,
                participantUserIds,
                winnerUserIds,
            );
            this.clearTracking(game.roomId);
        } catch (error) {
            this.logger.error(
                `Failed to persist completed game statistics for room ${game.roomId}; retrying after an ambiguous database response may double-count`,
                error instanceof Error ? error.stack : String(error),
            );
            throw error;
        }
    }

    private clearTracking(roomId: string): void {
        this.participantRegistry.delete(roomId);
        this.startedParticipants.delete(roomId);
        this.startedAt.delete(roomId);
        this.rewardedRooms.delete(roomId);
        this.entryFeeService.clear(roomId);
    }
}
