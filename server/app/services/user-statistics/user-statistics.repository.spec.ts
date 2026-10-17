import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { InternalServerErrorException } from '@nestjs/common';
import { UserStatisticsRepository } from './user-statistics.repository';

const COMPLETED_GAME_DURATION_SECONDS = 42;
const TOTAL_DURATION_SECONDS = 10;

describe('UserStatisticsRepository', () => {
    const rpc = jest.fn();
    const eq = jest.fn();
    const select = jest.fn(() => ({ eq }));
    const from = jest.fn(() => ({ select }));
    const supabaseAdmin = { client: { rpc, from } } as unknown as SupabaseAdminService;
    let repository: UserStatisticsRepository;

    beforeEach(() => {
        jest.clearAllMocks();
        repository = new UserStatisticsRepository(supabaseAdmin);
    });

    it('records every participant and winner in one RPC call', async () => {
        rpc.mockResolvedValue({ error: null });

        await repository.recordCompletedGame('classic', COMPLETED_GAME_DURATION_SECONDS, ['user-1', 'user-2'], ['user-2']);

        expect(rpc).toHaveBeenCalledTimes(1);
        expect(rpc).toHaveBeenCalledWith('record_completed_game', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_game_mode: 'classic',
            p_duration_seconds: COMPLETED_GAME_DURATION_SECONDS,
            p_participant_user_ids: ['user-1', 'user-2'],
            p_winner_user_ids: ['user-2'],
            /* eslint-enable @typescript-eslint/naming-convention */
        });
    });

    it('does not hide an RPC failure', async () => {
        rpc.mockResolvedValue({ error: { message: 'database unavailable' } });

        await expect(repository.recordCompletedGame('ctf', TOTAL_DURATION_SECONDS, ['user-1'], [])).rejects.toThrow(InternalServerErrorException);
    });

    it('returns both modes, fills missing rows with zeroes, and floors average seconds', async () => {
        eq.mockResolvedValue({
            data: [
                {
                    /* eslint-disable @typescript-eslint/naming-convention -- Supabase response column names */
                    game_mode: 'classic',
                    games_played: 3,
                    games_won: 2,
                    total_duration_seconds: TOTAL_DURATION_SECONDS,
                    /* eslint-enable @typescript-eslint/naming-convention */
                },
            ],
            error: null,
        });

        await expect(repository.getStatistics('user-1')).resolves.toEqual([
            { mode: 'classic', gamesPlayed: 3, gamesWon: 2, averageGameLengthSeconds: 3 },
            { mode: 'ctf', gamesPlayed: 0, gamesWon: 0, averageGameLengthSeconds: 0 },
        ]);
        expect(from).toHaveBeenCalledWith('user_game_statistics');
        expect(select).toHaveBeenCalledWith('game_mode, games_played, games_won, total_duration_seconds');
        expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
    });

    it('throws when statistics cannot be read', async () => {
        eq.mockResolvedValue({ data: null, error: { message: 'database unavailable' } });

        await expect(repository.getStatistics('user-1')).rejects.toThrow(InternalServerErrorException);
    });
});
