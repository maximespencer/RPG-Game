import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { makeGameBoard } from './make-board.function.test-utils';
import { MOCK_PLAYER_STATS_MAP } from './mock-player-stats.test-utils';

export const MOCK_GAME_STATS: GameStats = {
    roomId: '123',
    board: makeGameBoard(BoardSize.Small, TileType.Moon),
    playersStats: MOCK_PLAYER_STATS_MAP,
    startTime: new Date(),
    endTime: new Date(),
    nTurns: 10,
    visitedTiles: new Set(['0,3', '6,2']),
    usedDoors: new Set(['0,1', '1,2']),
    visitedSanctuaries: new Set(['sanctuary1']),
    nTeleportations: 3,
    flagHolders: new Set(['1', '3'])
};
