import { GameStatsColumns } from '@app/enums/stats/game-stats-columns.consts';

// Translation keys (assets/i18n) of each column header.
export const GAME_STATS_LABELS: Record<GameStatsColumns, string> = {
    [GameStatsColumns.Time]: 'stats.gameDuration',
    [GameStatsColumns.NumTurns]: 'stats.turnCount',
    [GameStatsColumns.NumTeleportations]: 'stats.teleportationCount',
    [GameStatsColumns.VisitedTilesPercent]: 'stats.tilesVisitedAtLeastOnce',
    [GameStatsColumns.UsedDoors]: 'stats.doorsUsed',
    [GameStatsColumns.UsedSanctuaries]: 'stats.sanctuariesUsed',
    [GameStatsColumns.NumFlagHolders]: 'stats.flagHolderCount',
};
