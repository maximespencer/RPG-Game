import { GameTile } from '@common/interfaces/game-tile.interface';

export interface PathfindingState {
    tileMap: Map<string, GameTile>;
    dist: Map<string, number>;
    unvisited: Set<string>;
}