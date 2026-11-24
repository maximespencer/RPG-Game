import { PlayerStatsColumns } from '@app/enums/stats/player-stats-columns.consts';

// Translation keys (assets/i18n) of each column header.
export const PLAYER_STATS_LABELS: Record<PlayerStatsColumns, string> = {
    [PlayerStatsColumns.Player]: 'stats.player',
    [PlayerStatsColumns.Team]: 'stats.team',
    [PlayerStatsColumns.NumCombats]: 'stats.combatCount',
    [PlayerStatsColumns.NumVictories]: 'stats.victoryCount',
    [PlayerStatsColumns.NumDefeats]: 'stats.defeatCount',
    [PlayerStatsColumns.NumDraws]: 'stats.drawCount',
    [PlayerStatsColumns.NumTotalLostHP]: 'stats.totalLivesLost',
    [PlayerStatsColumns.NumTotalTakenHP]: 'stats.totalLivesTaken',
    [PlayerStatsColumns.VisitedTilesPercent]: 'stats.tilesVisited',
    [PlayerStatsColumns.NumFlagPickups]: 'stats.flagPickups',
};
