import { Player } from '../interfaces/player.interface';
import { MOCK_CHARACTERS } from './mock-characters.const.test-utils';

export const MOCK_PLAYERS = {
    player1: {
        character: MOCK_CHARACTERS.character1,
        isOrganizer: true,
        isActive: true,
        socketId: '123',
        playerId: '1',
        nWins: 0,
        nLifePoints: 0,
    } as Player,
    player2: {
        character: MOCK_CHARACTERS.character2,
        isOrganizer: false,
        isActive: true,
        socketId: '456',
        playerId: '2',
        nWins: 0,
        nLifePoints: 0,
    } as Player,
    player3: {
        character: MOCK_CHARACTERS.character3,
        isOrganizer: false,
        isActive: true,
        socketId: '789',
        playerId: '3',
        nWins: 0,
        nLifePoints: 0,
    } as Player,
};