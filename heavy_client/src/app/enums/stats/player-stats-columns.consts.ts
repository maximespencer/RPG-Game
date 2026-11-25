
export enum PlayerStatsColumns {
    Player = 'player',
    // CTF only: who played together.
    Team = 'team',
    NumCombats = 'nCombats',
    NumVictories = 'nVictories',
    NumDefeats = 'numDefeats',
    NumDraws = 'nDraws',
    NumTotalLostHP = 'nTotalLostHP',
    NumTotalTakenHP = 'nTotalTakenHP',
    VisitedTilesPercent = 'visitedPercent',
    // CTF only (3.5.5.13).
    NumFlagPickups = 'nFlagPickups',
}