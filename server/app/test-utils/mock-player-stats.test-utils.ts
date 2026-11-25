import { AvatarEnum } from '@common/enums/avatar.enum';
import { PlayerStats } from '@common/interfaces/player-stats.interface';

export const MOCK_PLAYER_STATS_MAP = new Map<string, PlayerStats>([
    ['1', {
        player: { characterName: 'Alice', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
        playerId: '1',
        nCombats: 8,
        nVictories: 3,
        nDraws: 0,
        nTotalLostHP: 12,
        nTotalTakenHP: 8,
        visitedTiles: new Set(['0,0', '1,0', '2,1'])
    }],
    ['2', {
        player: { characterName: 'Bob', avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: true } },
        playerId: '2',
        nCombats: 4,
        nVictories: 1,
        nDraws: 0,
        nTotalLostHP: 15,
        nTotalTakenHP: 10,
        visitedTiles: new Set(['0,1', '1,1', '2,2'])
    }],
    ['3', {
        player: { characterName: 'Charlie', avatarSelected: { avatar: AvatarEnum.Avatar3, isTaken: true } },
        playerId: '3',
        nCombats: 6,
        nVictories: 4,
        nDraws: 0,
        nTotalLostHP: 20,
        nTotalTakenHP: 12,
        visitedTiles: new Set(['1,0', '1,1', '2,0'])
    }],
    ['4', {
        player: { characterName: 'Diana', avatarSelected: { avatar: AvatarEnum.Avatar4, isTaken: true } },
        playerId: '4',
        nCombats: 3,
        nVictories: 1,
        nDraws: 0,
        nTotalLostHP: 8,
        nTotalTakenHP: 5,
        visitedTiles: new Set(['0,0', '0,1', '1,0'])
    }],
    ['5', {
        player: { characterName: 'Evan', avatarSelected: { avatar: AvatarEnum.Avatar5, isTaken: true } },
        playerId: '5',
        nCombats: 7,
        nVictories: 5,
        nDraws: 0,
        nTotalLostHP: 18,
        nTotalTakenHP: 14,
        visitedTiles: new Set(['2,0', '2,1', '2,2'])
    }],
    ['6', {
        player: { characterName: 'Fiona', avatarSelected: { avatar: AvatarEnum.Avatar6, isTaken: true } },
        playerId: '6',
        nCombats: 10,
        nVictories: 0,
        nDraws: 0,
        nTotalLostHP: 6,
        nTotalTakenHP: 3,
        visitedTiles: new Set(['0,2', '1,2'])
    }]
]);
