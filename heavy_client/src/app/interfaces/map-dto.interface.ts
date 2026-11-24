import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Board } from '@common/interfaces/board.interface';

export interface MapDto {
    name: string,
    description: string,
    size: BoardSize,
    mode: GameType,
    image?: string,
    board: Board,
}
