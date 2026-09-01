import { GameType } from '@common/enums/game-type.enum';

export const MAX_ACTIONS: Record<GameType, number> = {
    [GameType.Classic]: 1,
    [GameType.Ctf]: 1,
};