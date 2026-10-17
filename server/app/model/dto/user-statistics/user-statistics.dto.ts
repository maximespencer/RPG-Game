import { ApiProperty } from '@nestjs/swagger';

export const USER_STATISTICS_GAME_MODES = ['classic', 'ctf'] as const;

export type UserStatisticsGameMode = (typeof USER_STATISTICS_GAME_MODES)[number];

export class UserGameModeStatisticsDto {
    @ApiProperty({ enum: USER_STATISTICS_GAME_MODES })
    mode: UserStatisticsGameMode;

    @ApiProperty({ example: 12 })
    gamesPlayed: number;

    @ApiProperty({ example: 5 })
    gamesWon: number;

    @ApiProperty({ example: 841 })
    averageGameLengthSeconds: number;
}
