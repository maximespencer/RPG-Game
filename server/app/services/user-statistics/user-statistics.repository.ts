import {
    USER_STATISTICS_GAME_MODES,
    UserGameModeStatisticsDto,
    UserStatisticsGameMode,
} from '@app/model/dto/user-statistics/user-statistics.dto';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { Injectable, InternalServerErrorException } from '@nestjs/common';

/* eslint-disable @typescript-eslint/naming-convention -- Supabase returns database column names verbatim */
interface UserGameStatisticsRow {
    game_mode: UserStatisticsGameMode;
    games_played: number | string;
    games_won: number | string;
    total_duration_seconds: number | string;
}
/* eslint-enable @typescript-eslint/naming-convention */

@Injectable()
export class UserStatisticsRepository {
    constructor(private readonly supabaseAdmin: SupabaseAdminService) {}

    async recordCompletedGame(
        mode: UserStatisticsGameMode,
        durationSeconds: number,
        participantUserIds: string[],
        winnerUserIds: string[],
    ): Promise<void> {
        const { error } = await this.supabaseAdmin.client.rpc('record_completed_game', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_game_mode: mode,
            p_duration_seconds: durationSeconds,
            p_participant_user_ids: participantUserIds,
            p_winner_user_ids: winnerUserIds,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error) {
            throw new InternalServerErrorException('Impossible d’enregistrer les statistiques de la partie');
        }
    }

    async getStatistics(userId: string): Promise<UserGameModeStatisticsDto[]> {
        const { data, error } = await this.supabaseAdmin.client
            .from('user_game_statistics')
            .select('game_mode, games_played, games_won, total_duration_seconds')
            .eq('user_id', userId);

        if (error) {
            throw new InternalServerErrorException('Impossible de récupérer les statistiques de jeu');
        }

        const rowsByMode = new Map((data as UserGameStatisticsRow[] | null)?.map((row) => [row.game_mode, row]) ?? []);

        return USER_STATISTICS_GAME_MODES.map((mode) => this.toDto(mode, rowsByMode.get(mode)));
    }

    private toDto(mode: UserStatisticsGameMode, row?: UserGameStatisticsRow): UserGameModeStatisticsDto {
        const gamesPlayed = Number(row?.games_played ?? 0);
        const gamesWon = Number(row?.games_won ?? 0);
        const totalDurationSeconds = Number(row?.total_duration_seconds ?? 0);

        return {
            mode,
            gamesPlayed,
            gamesWon,
            averageGameLengthSeconds: gamesPlayed === 0 ? 0 : Math.floor(totalDurationSeconds / gamesPlayed),
        };
    }
}
