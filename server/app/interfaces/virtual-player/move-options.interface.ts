import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';

export interface MoveOptions {
    maxMoves: number;
    hasAction: boolean;
    wantsFlagPickup: boolean;
    isFleeing?: boolean;
    goal?: VirtualPlayerMainMoveGoal;
}