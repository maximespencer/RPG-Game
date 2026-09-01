import { ProfileType } from '../enums/profile-type.enum';
import { Player } from './player.interface';

export interface VirtualPlayer extends Player {
    isVirtual: true;
    profile: ProfileType;
    movesLeft?: number;
    isOnShuttle?: boolean;
    hasAction?: boolean;
}