import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Board } from '@common/interfaces/board.interface';

export interface Map {
    _id: string;
    name: string;
    description: string;
    size: BoardSize;
    mode: GameType;
    image: string;
    isVisible: boolean;
    lastModified: string;
    board?: Board;
}

export interface MapVisibilityData {
    _id: string;
    name: string;
    isVisible: boolean;
}