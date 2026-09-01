import { Player } from '@common/interfaces/player.interface';

export interface MoveRequest {
    roomId: string;
    player: Player;
}