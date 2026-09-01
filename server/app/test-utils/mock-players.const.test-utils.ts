import { Player } from '@common/interfaces/player.interface';
import { MOCK_CHARACTERS } from './mock-characters.const.test-utils';

export const MOCK_PLAYERS = {
    player1: {
        character: MOCK_CHARACTERS.character1,
        isOrganizer: true,
        isActive: true,
    } as Player,
    player2: {
        character: MOCK_CHARACTERS.character2,
        isOrganizer: false,
        isActive: true,
    } as Player,
    player3: {
        character: MOCK_CHARACTERS.character3,
        isOrganizer: false,
        isActive: true,
    } as Player,

    player4: {
        character: MOCK_CHARACTERS.character4,
        isOrganizer: false,
        isActive: true,
    } as Player,
};