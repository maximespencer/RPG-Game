import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';

export interface DropInAccepted {
    game: Game;
    player: Player;
    // The turn of game.currPlayer is about to start (countdown) rather than already going on.
    isTurnStarting: boolean;
}
