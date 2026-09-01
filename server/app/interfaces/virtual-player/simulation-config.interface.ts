import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';


export interface SimulationConfig {
    game: Game;
    fullPath: Vec2[];
    maxMovePoints: number;
    hasAction: boolean;
    goal: VirtualPlayerMainMoveGoal;
    isOnShuttle: boolean;
}
