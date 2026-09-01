import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Board } from '@common/interfaces/board.interface';

export interface EditorSnapshot {
    description: string,
    gameName: string,
    board: Board,
    size: BoardSize,
    mode: GameType,
}