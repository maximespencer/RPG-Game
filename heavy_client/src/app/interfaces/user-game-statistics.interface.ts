export type UserStatisticsGameMode = 'classic' | 'ctf';

export interface UserGameModeStatistics {
    mode: UserStatisticsGameMode;
    gamesPlayed: number;
    gamesWon: number;
    averageGameLengthSeconds: number;
}
