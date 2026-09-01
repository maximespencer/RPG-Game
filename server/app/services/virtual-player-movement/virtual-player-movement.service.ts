import { SimulationConfig } from '@app/interfaces/virtual-player/simulation-config.interface';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { MovementSimulationService } from '@app/services/virtual-player-services/movement-simulation/movement-simulation.service';
import { PathFinderService } from '@app/services/virtual-player-services/path-finder/path-finder.service';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';

/**
 * Handles movement for virtual players
 * Uses Simulator and PathFinder services to tests and find a path
 * and movement sequence
 */
@Injectable()
export class VirtualPlayerMovementService {

    constructor(
        private readonly pathfinding: PathFinderService,
        private readonly simulator: MovementSimulationService,
        private readonly helper: MovementHelperService,
    ) {}

    computeShortestPath(game: Game, startPos: Vec2, goalPos: Vec2): Vec2[] {
        return this.pathfinding.computeShortestPath(game, startPos, goalPos);
    }

    computeKShortestPaths(game: Game, startPos: Vec2, goalPos: Vec2, k: number): Vec2[][] {
        return this.pathfinding.computeKShortestPaths(game, startPos, goalPos, k);
    }

    computePathCost(game: Game, startPos: Vec2, goalPos: Vec2): number {
        return this.pathfinding.computePathCost(game, startPos, goalPos);
    }

    simulatePathTraversal(config: SimulationConfig) {
        return this.simulator.simulate(config);
    }

    computeReachableTiles(game: Game, startPos: Vec2, maxMovePoints: number): GameTile[] {
        return this.pathfinding.computeReachableTiles(game, startPos, maxMovePoints);
    }

    checkIsAdjacent(firstPos: Vec2, secondPos: Vec2): boolean {
        return this.helper.checkIsAdjacent(firstPos, secondPos);
    }
}