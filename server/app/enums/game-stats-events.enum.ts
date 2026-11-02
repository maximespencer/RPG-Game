
export enum GameStatsEvents {
    NewGameStart = 'statsNewGameStart',
    NewTurn = 'statsNewTurn',
    TileVisited = 'statsTileVisited',
    DoorUsed = 'statsDoorUsed',
    GameEndedTime = 'statsGameEndedTime',
    NewCombat = 'statsNewCombat',
    CombatRoundDamage = 'statsCombatDamage',
    CombatDone = 'statsCombatDone',
    GameWinner = 'statsGameWinnerDone',
    PlayerQuit = 'statsPlayerQuit',
    PlayerJoined = 'statsPlayerJoined',
    // A player picked the flag up (CTF).
    FlagHolder = 'statsFlagHolder',
    Teleportation = 'statsTeleportation',
}