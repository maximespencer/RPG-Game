import { Vec2 } from '@common/interfaces/vec2';

export interface MovementResolution {
    path: Vec2[];
    usedAction: boolean;
    doorOpened?: Vec2;
    doorClosed?: Vec2;
    boardedShuttle?: Vec2;
    unboardedShuttle?: Vec2;
    remainingMoves: number;
    isOnShuttle?: boolean;
}
