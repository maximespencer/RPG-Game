import { Character } from '../character.interface';

// Serializes player stats to be supported in socket communication
export interface SerializedPlayerStats {
    player: Partial<Character>;
    playerId: string;
    nCombats: number;
    nVictories: number;
    nDraws: number;
    nTotalLostHP: number;
    nTotalTakenHP: number;
    nFlagPickups?: number;
    visitedTiles: string[];
}