import { ShortestPathState } from '@app/interfaces/virtual-player/shortest-path-state.interface';

export interface PathReconstructionState extends ShortestPathState {
    forbiddenEdges: Set<string>;
}