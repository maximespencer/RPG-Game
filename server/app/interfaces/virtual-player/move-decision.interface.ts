import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { Vec2 } from '@common/interfaces/vec2';

export interface MoveDecision {
    type: VirtualPlayerDecisionType.Move;
    path: Vec2[];
    usedAction?: boolean;
    doorOpened?: Vec2;
    doorClosed?: Vec2;
    boardedShuttle?: Vec2;
    unboardedShuttle?: Vec2;
    pickUpFlag?: boolean;
    isOnShuttle?: boolean;
    remainingMoves: number;
}
