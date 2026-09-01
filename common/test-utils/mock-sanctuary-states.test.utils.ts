import { Player } from '@common/interfaces/player.interface';
import { SanctuaryData } from '@common/interfaces/sanctuary-data.interface';

export const mockSanctuaryStates: Record<string, SanctuaryData> = {
    sanctuary1: {
        active: true,
        activeRounds: 2,
        player: 'PlayerA' as unknown as Player,
    },
    sanctuary2: {
        active: false,
        activeRounds: 0,
        player: 'PlayerB' as unknown as Player,
    },
    sanctuary3: {
        active: true,
        activeRounds: 5,
        player: 'PlayerA' as unknown as Player,
    },
    sanctuary4: {
        active: false,
        activeRounds: 1,
        player: 'PlayerC' as unknown as Player,
    },
};
