import { TeamInfo } from '@common/interfaces/team-info.interface';
import { BoardSize } from '../enums/board-size.enum';
import { GameAccess } from '../enums/game-access.enum';
import { GameType } from '../enums/game-type.enum';
import { Avatar } from './avatar.interface';
import { GameBoard } from './game-board.interface';
import { Player } from './player.interface';
import { SanctuaryData } from './sanctuary-data.interface';
import { Vec2 } from './vec2';
export interface Game {
    roomId: string,
    organizerUserId?: string,
    access?: GameAccess,
    // Coins every human player pays to enter (the organizer too); 0 or missing for a free game.
    entryFee?: number,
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
    // Set by the organizer in the waiting room, frozen once the game starts.
    isDropInDropOut?: boolean;
    hasStarted?: boolean;
    // Starting points no active player owns: a drop-in takes one, a drop-out gives its own back.
    freeStartingPoints?: Vec2[];
    movesRemaining?: number;
    bonusMovesRemaining?: number;
    actionsRemaining?: number;
}
