import { Character } from './character.interface';
import { Vec2 } from './vec2';

export interface Player {
    character: Character,
    isOrganizer: boolean,
    isActive: boolean,
    socketId: string
    // The account behind a human player (3.4.1.4), set by the server on create/join: a ProfileAvatarEnum
    // path or an uploaded photo's public URL. Absent for virtual players, which have no account.
    accountAvatar?: string | null;
    position?: Vec2,
    initPosition?: Vec2,
    playerId: string,
    nWins: number,
    nLifePoints: number,
    hasFlag?:boolean
    isVirtual?: boolean;
    isFrozen?: boolean;
}

