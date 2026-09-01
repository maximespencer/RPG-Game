import { PathfindingState } from '@app/interfaces/virtual-player/pathfinding-state.interface';

export interface ShortestPathState extends PathfindingState {
    prev: Map<string, string | null>;
}