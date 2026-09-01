import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';

export interface VirtualPlayerStrategy {
    decide(
        game: Game,
        virtualPlayer: VirtualPlayer,
        maxMoves: number,
        hasAction: boolean,
    );
}
