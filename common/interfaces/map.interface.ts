import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapState } from '@common/enums/map-state.enum';
import { Board } from '@common/interfaces/board.interface';

export interface Map {
    _id: string;
    name: string;
    description: string;
    size: BoardSize;
    mode: GameType;
    image: string;
    state: MapState;
    ownerId: string | null;
    // Resolved by the server from Supabase profiles on read; never stored.
    ownerUsername?: string | null;
    lastModified: string;
    board?: Board;
}
