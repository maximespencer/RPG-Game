import { BoardSize } from '../enums/board-size.enum';
import { MaxPlayers } from '../enums/max-players.enum';

export const MAX_PLAYERS_PER_BOARD_SIZE: Record<BoardSize, number> = {
    [BoardSize.Small]: MaxPlayers.SmallMax,
    [BoardSize.Medium]: MaxPlayers.MediumMax,
    [BoardSize.Large]: MaxPlayers.LargeMax,
}