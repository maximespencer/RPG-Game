import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';

export interface CtfContext {
    game: Game;
    virtualPlayer: VirtualPlayer;
    pos: Vec2;
    maxMoves: number;
    hasAction: boolean;
}
