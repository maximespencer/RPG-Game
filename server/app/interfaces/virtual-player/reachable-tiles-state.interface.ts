import { PathfindingState } from '@app/interfaces/virtual-player/pathfinding-state.interface';

export interface ReachableTilesState extends PathfindingState {
    maxMovePoints: number;
}