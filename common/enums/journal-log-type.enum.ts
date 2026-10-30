export enum LogType {
    GameLog = 'GameLog',
    TurnStart = 'TurnStart',
    GameEnd = 'GameEnd',
    PlayerAbandon = 'PlayerAbandon',
    FlagPickedUp = 'FlagPickedUp',
    FlagDropped = 'FlagDropped',
    FlagTransfered = 'FlagTransferred',

    DebugLog = 'DebugLog',
    DebugEnabled = 'DebugEnabled',
    DebugDisabled = 'DebugDisabled',

    ActionLog = 'ActionLog',
    DoorOpened = 'DoorOpened',
    DoorClosed = 'DoorClosed',
    SpaceshipEmbark = 'BoatEmbark',
    SpaceshipDisembark = 'BoatDisembark',
    Teleportation = 'Teleportation',

    CombatLog = 'Combatlog',
    CombatStart = 'CombatStart',
    CombatWin = 'CombatWin',
    CombatDraw = 'CombatDraw',
    CombatResult = 'CombatResult',
}