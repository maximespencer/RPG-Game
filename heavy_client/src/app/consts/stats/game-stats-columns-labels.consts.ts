import { GameStatsColumns } from '@app/enums/stats/game-stats-columns.consts';

export const GAME_STATS_LABELS: Record<GameStatsColumns, string> = {
    [GameStatsColumns.Time]: 'Durée\n du jeu',
    [GameStatsColumns.NumTurns]: 'Nombre\n de tours',
    [GameStatsColumns.NumTeleportations]: 'Nombre de téléportations',
    [GameStatsColumns.VisitedTilesPercent]: 'Tuiles visitées ≥ 1 fois (%)',
    [GameStatsColumns.UsedDoors]: 'Portes utilisées (%)',
    [GameStatsColumns.UsedSanctuaries]: 'Sanctuaires utilisés (%)',
    [GameStatsColumns.NumFlagHolders]: 'Nombre de\n détenteurs du drapeau',
};