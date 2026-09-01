import { PlayerStatsColumns } from '@app/enums/stats/player-stats-columns.consts';

export const PLAYER_STATS_LABELS: Record<PlayerStatsColumns, string> = {
    [PlayerStatsColumns.Player]: 'Joueur',
    [PlayerStatsColumns.NumCombats]: 'Nombre\n de combats',
    [PlayerStatsColumns.NumVictories]: 'Nombre\n de victoires',
    [PlayerStatsColumns.NumDefeats]: 'Nombre\n de défaites',
    [PlayerStatsColumns.NumTotalLostHP]: 'Total\n vies perdues',
    [PlayerStatsColumns.NumTotalTakenHP]: 'Total\n vies prises',
    [PlayerStatsColumns.VisitedTilesPercent]: 'Tuiles visitées (%)',
};