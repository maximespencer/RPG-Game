import { TeamInfo } from '@common/interfaces/team-info.interface';
import { BoardSize } from '../enums/board-size.enum';
import { GameType } from '../enums/game-type.enum';
import { Avatar } from './avatar.interface';
import { GameBoard } from './game-board.interface';
import { Player } from './player.interface';
import { SanctuaryData } from './sanctuary-data.interface';
export interface Game {
    roomId: string,
    players: Player[],
    currPlayer?: Player,
    mapId: string,
    maxPlayers: number,
    isLocked: boolean
    availableAvatars?: Avatar[];
    board: GameBoard;
    boardSize: BoardSize;
    isDebug: boolean,
    gameMode: GameType,
    teams?: TeamInfo[];
    sanctuaryStates?: Record<string, SanctuaryData>
    movesRemaining?: number;
    bonusMovesRemaining?: number;
    actionsRemaining?: number;
}
