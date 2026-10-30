import { Character } from './character.interface'

export interface PlayerStats {
    player: Partial<Character>, // name, character image
    // The account's equipped username color, as on Player.accountNameColor.
    nameColor?: string | null,
    playerId: string,
    nCombats: number,
    nVictories: number,
    nTotalLostHP: number,
    nTotalTakenHP: number,
    // Times the player picked the flag up, in a CTF game (3.5.5.13).
    nFlagPickups?: number,
    visitedTiles: Set<string> //string is a stringify tile position
    // Left the game and was not back in it when it ended.
    hasLeft?: boolean
}