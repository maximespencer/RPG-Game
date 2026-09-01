import { Character } from './character.interface';
import { Vec2 } from './vec2';

export interface Player {
    character: Character,
    isOrganizer: boolean,
    isActive: boolean,
    socketId: string
    position?: Vec2,
    initPosition?: Vec2,
    playerId: string,
    nWins: number,
    nLifePoints: number,
    hasFlag?:boolean
    isVirtual?: boolean;
    isFrozen?: boolean;
}

