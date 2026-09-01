import { LogType } from '@common/enums/journal-log-type.enum';


export const JournalMessage = {
    [LogType.GameLog]: `GameLog`,
    [LogType.TurnStart]: `---- C'est maintenant le tour de {player} : ----`,
    [LogType.PlayerAbandon]: `{player} a abandonné la partie.`,
    [LogType.GameEnd]: `Fin de partie. Joueurs restants : {players}.`,
    [LogType.FlagPickedUp]: `Le joueur {player} a récupérer le drapeau.`,
    [LogType.FlagDropped]: `Le joueur {player} a perdu le drapeau.`,
    [LogType.FlagTransfered]: `{playerOne} a transféré le drapeau à {playerTwo}.`,

    [LogType.DebugLog]: `DebugLog`,
    [LogType.DebugEnabled]: `Mode débogage activé.`,
    [LogType.DebugDisabled]: `Mode débogage désactivé.`,

    [LogType.ActionLog]: `ActionLog`,
    [LogType.DoorOpened]: `{player} a ouvert une porte.`,
    [LogType.DoorClosed]: `{player} a fermé une porte.`,
    [LogType.SpaceshipEmbark]: `{player} est monté à bord d'un vaisseau.`,
    [LogType.SpaceshipDisembark]: `{player} a quitté le vaisseau.`,
    [LogType.HealthSanctuaryUsed]: `{player} a utilisé un sanctuaire de soin en mode normal.`,
    [LogType.HealthSanctuaryGambleSuccess]: `{player} a utilisé un sanctuaire de soin et a remporté le double ou rien.`,
    [LogType.HealthSanctuaryGambleFail]: `{player} a utilisé un sanctuaire de soin et a échoué le double ou rien.`,
    [LogType.CombatSanctuaryUsed]: `{player} a utilisé un sanctuaire de combat en mode normal.`,
    [LogType.CombatSanctuaryGambleSuccess]: `{player} a utilisé un sanctuaire de combat et a remporté le double ou rien.`,
    [LogType.CombatSanctuaryGambleFail]: `{player} a utilisé un sanctuaire de combat et a échoué le double ou rien.`,
    [LogType.Teleportation]: `{player} s'est téléporté de {from} vers {to}.`,

    [LogType.CombatLog]: `CombatLog`,
    [LogType.CombatStart]: `{playerOne} engage le combat contre {playerTwo} !`,
    [LogType.CombatWin]: `Combat terminé : {playerOne} est victorieux contre {playerTwo}.`,
    [LogType.CombatDraw]: `Combat terminé : Match nul entre {playerOne} et {playerTwo}.`,
    [LogType.CombatResult]: `---- Résultat du tour de combat : ----
    {playerOne} attaque {playerTwo} : 
    {p1BonusAtk} + {p1RollAtk} VS {p2BonusDef} + {p2RollDef} → {result1} points de dégâts.
    {playerTwo} contre-attaque {playerOne} : 
    {p2BonusAtk} + {p2RollAtk} VS {p1BonusDef} + {p1RollDef} → {result2} points de dégâts.`,
};