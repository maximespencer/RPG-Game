import { GameBoard } from '../game-board.interface';
import { SerializedPlayerStats } from './serialized-player-stats.interface';

// Serializes GameStats object to be supported in socket communication
export interface SerializedGameStats {
    roomId: string;
    board: GameBoard;
    playersStats: [string, SerializedPlayerStats][];
    startTime: string;
    endTime: string;
    nTurns: number;
    visitedTiles: string[];
    usedDoors: string[];
    visitedSanctuaries: string[];
    nTeleportations?: number;
    flagHolders?: string[];
}