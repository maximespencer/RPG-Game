export const USER_STATISTICS_GAME_MODES = ['classic', 'ctf'] as const;

export type UserStatisticsGameMode = (typeof USER_STATISTICS_GAME_MODES)[number];

export class UserGameModeStatisticsDto {
    mode: UserStatisticsGameMode;
    gamesPlayed: number;
    gamesWon: number;
    averageGameLengthSeconds: number;
}
