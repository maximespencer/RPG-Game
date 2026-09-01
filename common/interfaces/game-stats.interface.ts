import { GameBoard } from './game-board.interface';
import { PlayerStats } from './player-stats.interface';

export interface GameStats {
    roomId: string,
    board: GameBoard,
    playersStats: Map<string, PlayerStats>, // string is playerId
    startTime: Date,
    endTime: Date,
    nTurns: number,
    visitedTiles: Set<string>, // stringified tile position
    usedDoors: Set<string>, // stringified tile position
    visitedSanctuaries: Set<string>, //sanctuary id
    nTeleportations?: number;
    flagHolders?: Set<string>, // player id
}