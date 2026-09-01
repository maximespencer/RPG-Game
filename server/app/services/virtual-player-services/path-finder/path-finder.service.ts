/* eslint-disable max-lines */
import { SHUTTLE_MOVEMENT_COST } from '@app/constants/shuttle-cost.const';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { TILES_COST } from '@common/constants/tile-cost-consts';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';

/** 
 * INTERFACES USED FOR FUNCTIONS IN THIS FILE ONLY
 * IN THE GOAL OF REDUCING FUNCTION PARAMETERS AND IMPROVING READABILITY
 */
interface DijkstraState {
    tileMap: Map<string, GameTile>;
    dist: Map<string, number>;
    prev: Map<string, string | null>;
    unvisited: Set<string>;
}

interface PathfindingContext {
    tiles: GameTile[];
    startPos: Vec2;
    goalPos: Vec2;
    teleportPairs: Map<string, Vec2>;
    shuttleTiles: Set<string>;
}

interface PathConstraints {
    forbiddenKeys?: Set<string>;
    forbiddenEdges?: Set<string>;
}

interface ReachableContext {
    tileMap: Map<string, GameTile>;
    dist: Map<string, number>;
    unvisited: Set<string>;
    maxMovePoints: number;
    teleportPairs: Map<string, Vec2>;
    shuttleTiles: Set<string>;
}

interface RelaxationContext {
    currentPos: Vec2;
    currentKey: string;
    state: DijkstraState;
    teleportPairs: Map<string, Vec2>;
    shuttleTiles: Set<string>;
}

/**
 * Handles all pathfinding logic and algorithms for virtual players
 */
@Injectable()
export class PathFinderService {
    constructor(private readonly helper: MovementHelperService) {}

    computeShortestPath(game: Game, startPos: Vec2, goalPos: Vec2): Vec2[] {
        const context = this.createPathfindingContext(game, startPos, goalPos);
        return this.runDijkstra(context, {});
    }

    computeKShortestPaths(game: Game, startPos: Vec2, goalPos: Vec2, k: number): Vec2[][] {
        const allPaths: Vec2[][] = [];
        const forbiddenEdges = new Set<string>();
        const context = this.createPathfindingContext(game, startPos, goalPos);

        for (let i = 0; i < k; i += 1) {
            const path = this.runDijkstra(context, { forbiddenEdges });
            if (path.length === 0) break;

            allPaths.push(path);

            for (let j = 0; j < path.length - 1; j += 1) {
                const edgeKey = this.helper.composeEdgeKey(path[j], path[j + 1]);
                forbiddenEdges.add(edgeKey);
            }
        }

        return allPaths;
    }

    computePathCost(game: Game, startPos: Vec2, goalPos: Vec2): number {
        if (startPos.x === goalPos.x && startPos.y === goalPos.y) return 0;

        const context = this.createPathfindingContext(game, startPos, goalPos);
        const path = this.runDijkstra(context, {});

        if (path.length === 0) return Number.POSITIVE_INFINITY;

        return this.calculatePathCost(game.board.tiles, path, startPos);
    }

    computeReachableTiles(game: Game, startPos: Vec2, maxMovePoints: number): GameTile[] {
        const tileMap = this.helper.createTileMap(game.board.tiles);
        const teleportPairs = this.helper.buildTeleportPairMap(game.board.tiles);
        const shuttleTiles = this.helper.findShuttleTiles(game.board.tiles);
        const startKey = this.helper.composePositionKey(startPos);

        if (!tileMap.has(startKey)) return [];

        const dist = new Map<string, number>();
        const unvisited = new Set<string>();

        tileMap.forEach((_tile, key) => {
            dist.set(key, Number.POSITIVE_INFINITY);
            unvisited.add(key);
        });

        dist.set(startKey, 0);

        const context: ReachableContext = {
            tileMap,
            dist,
            unvisited,
            maxMovePoints,
            teleportPairs,
            shuttleTiles,
        };

        this.runDijkstraReachable(context);

        return this.collectReachableTiles(context);
    }

    private createPathfindingContext(game: Game, startPos: Vec2, goalPos: Vec2): PathfindingContext {
        return {
            tiles: game.board.tiles,
            startPos,
            goalPos,
            teleportPairs: this.helper.buildTeleportPairMap(game.board.tiles),
            shuttleTiles: this.helper.findShuttleTiles(game.board.tiles),
        };
    }

    private calculatePathCost(tiles: GameTile[], path: Vec2[], startPos: Vec2): number {
        let cost = 0;
        let onShuttle = this.helper.hasSkyTileWithShuttle(tiles, startPos);
        let inTeleportation = false;

        for (const pathPos of path) {
            const tile = this.helper.findTileAtPosition(tiles, pathPos);
            if (!tile) return Number.POSITIVE_INFINITY;

            if (this.isTeleportationTile(tile)) {
                inTeleportation = !inTeleportation;
                continue;
            }

            const eff = this.helper.resolveEffectiveTileType(tile);
            if (eff === null) return Number.POSITIVE_INFINITY;

            const isShuttleTile = this.helper.hasSkyTileWithShuttle(tiles, pathPos);
            if (onShuttle && isShuttleTile) {
                cost += SHUTTLE_MOVEMENT_COST;
            } else {
                const tileCost = TILES_COST[eff];
                if (!Number.isFinite(tileCost)) return Number.POSITIVE_INFINITY;
                cost += tileCost;
                onShuttle = isShuttleTile;
            }
        }
        return cost;
    }

    private collectReachableTiles(context: ReachableContext): GameTile[] {
        const reachable: GameTile[] = [];
        context.dist.forEach((value, key) => {
            if (value <= context.maxMovePoints) {
                const tile = context.tileMap.get(key);
                if (tile && !this.isTeleportationTile(tile) && !tile.player) {
                    reachable.push(tile);
                }
            }
        });
        return reachable;
    }

    private runDijkstra(context: PathfindingContext, constraints: PathConstraints): Vec2[] {
        const tileMap = this.helper.createTileMap(context.tiles);
        const startKey = this.helper.composePositionKey(context.startPos);
        const goalKey = this.helper.composePositionKey(context.goalPos);

        if (!tileMap.has(startKey) || !tileMap.has(goalKey)) return [];

        const state = this.initializeDijkstraState(tileMap, startKey);

        while (state.unvisited.size > 0) {
            const current = this.selectMinDistanceNode(state.unvisited, state.dist);
            if (!current || current === goalKey) break;

            state.unvisited.delete(current);
            const tile = tileMap.get(current);
            if (tile) {
                this.relaxNeighbors(
                    {
                        currentPos: tile.position,
                        currentKey: current,
                        state,
                        teleportPairs: context.teleportPairs,
                        shuttleTiles: context.shuttleTiles,
                    },
                    constraints
                );
            }
        }

        const goalDist = state.dist.get(goalKey);
        if (!Number.isFinite(goalDist)) return [];

        return this.reconstructPath(startKey, goalKey, tileMap, state.prev);
    }

    private runDijkstraReachable(context: ReachableContext): void {
        while (context.unvisited.size > 0) {
            const current = this.selectMinDistanceNode(context.unvisited, context.dist);
            if (!current) break;

            const distance = context.dist.get(current);
            if (distance === undefined || distance > context.maxMovePoints) break;

            context.unvisited.delete(current);
            const tile = context.tileMap.get(current);
            if (tile) {
                this.relaxNeighborsReachable(tile.position, current, context);
            }
        }
    }

    private initializeDijkstraState(tileMap: Map<string, GameTile>, startKey: string): DijkstraState {
        const dist = new Map<string, number>();
        const prev = new Map<string, string | null>();
        const unvisited = new Set<string>();

        tileMap.forEach((_t, key) => {
            dist.set(key, Number.POSITIVE_INFINITY);
            prev.set(key, null);
            unvisited.add(key);
        });

        dist.set(startKey, 0);

        return { tileMap, dist, prev, unvisited };
    }

    private relaxNeighbors(context: RelaxationContext, constraints: PathConstraints): void {
        const base = context.state.dist.get(context.currentKey);
        if (base === undefined) return;

        const currentOnShuttle = context.shuttleTiles.has(context.currentKey);
        const neighbors = this.helper.generateNeighbors(context.currentPos);

        for (const neighborPos of neighbors) {
            const key = this.helper.composePositionKey(neighborPos);

            if (!this.shouldProcessNeighbor(key, context, neighborPos, constraints)) continue;

            const tile = context.state.tileMap.get(key);
            if (!tile) continue;

            if (this.isTeleportationTile(tile)) {
                this.relaxTeleportation(key, base, context);
                continue;
            }

            this.relaxNormalNeighbor(key, tile, base, currentOnShuttle, context);
        }
    }

    private relaxTeleportation(sourceKey: string, baseDistance: number, context: RelaxationContext): void {
        this.relaxTeleportSource(sourceKey, baseDistance, context);
        this.relaxTeleportDestination(sourceKey, baseDistance, context);
    }

    private relaxTeleportSource(sourceKey: string, baseDistance: number, context: RelaxationContext): void {
        if (!context.state.unvisited.has(sourceKey)) return;

        const newDistance = baseDistance + TILES_COST[TileType.Teleportation];
        const currentDistance = context.state.dist.get(sourceKey);

        if (currentDistance === undefined || newDistance < currentDistance) {
            context.state.dist.set(sourceKey, newDistance);
            context.state.prev.set(sourceKey, context.currentKey);
        }
    }

    private relaxTeleportDestination(sourceKey: string, baseDistance: number, context: RelaxationContext): void {
        const destinationPos = context.teleportPairs.get(sourceKey);
        if (!destinationPos) return;

        const destKey = this.helper.composePositionKey(destinationPos);
        const destTile = context.state.tileMap.get(destKey);

        if (!destTile || !context.state.unvisited.has(destKey)) return;

        const newDistance = baseDistance + TILES_COST[TileType.Teleportation];
        const currentDistance = context.state.dist.get(destKey);

        if (currentDistance === undefined || newDistance < currentDistance) {
            context.state.dist.set(destKey, newDistance);
            context.state.prev.set(destKey, sourceKey);
        }
    }

    private relaxNormalNeighbor(
        key: string,
        tile: GameTile,
        baseDistance: number,
        currentOnShuttle: boolean,
        context: RelaxationContext
    ): void {
        const eff = this.helper.resolveEffectiveTileType(tile);
        if (eff === null) return;

        const neighborOnShuttle = context.shuttleTiles.has(key);
        const cost = this.calculateMovementCost(currentOnShuttle, neighborOnShuttle, eff);

        if (!Number.isFinite(cost)) return;

        const newDistance = baseDistance + cost;
        const currentDistance = context.state.dist.get(key);

        if (currentDistance === undefined || newDistance < currentDistance) {
            context.state.dist.set(key, newDistance);
            context.state.prev.set(key, context.currentKey);
        }
    }

    private shouldProcessNeighbor(
        neighborKey: string,
        context: RelaxationContext,
        neighborPos: Vec2,
        constraints: PathConstraints
    ): boolean {
        if (!context.state.unvisited.has(neighborKey)) return false;

        // Check forbidden keys constraint
        if (constraints.forbiddenKeys?.has(neighborKey)) return false;

        // Check forbidden edges constraint
        if (constraints.forbiddenEdges) {
            const edgeKey = this.helper.composeEdgeKey(context.currentPos, neighborPos);
            if (constraints.forbiddenEdges.has(edgeKey)) return false;
        }

        return true;
    }

    private relaxNeighborsReachable(currentPos: Vec2, currentKey: string, context: ReachableContext): void {
        const base = context.dist.get(currentKey);
        if (base === undefined) return;

        const currentOnShuttle = context.shuttleTiles.has(currentKey);
        const neighbors = this.helper.generateNeighbors(currentPos);

        for (const neighborPos of neighbors) {
            const key = this.helper.composePositionKey(neighborPos);
            if (!context.unvisited.has(key)) continue;

            const tile = context.tileMap.get(key);
            if (!tile) continue;

            if (this.isTeleportationTile(tile)) {
                this.relaxTeleportationReachable(key, base, context);
                continue;
            }

            this.relaxNormalNeighborReachable(key, tile, base, currentOnShuttle, context);
        }
    }

    private relaxTeleportationReachable(sourceKey: string, baseDistance: number, context: ReachableContext): void {
        this.relaxTeleportSourceReachable(sourceKey, baseDistance, context);
        this.relaxTeleportDestinationReachable(sourceKey, baseDistance, context);
    }

    private relaxTeleportSourceReachable(sourceKey: string, baseDistance: number, context: ReachableContext): void {
        const newDistance = baseDistance + TILES_COST[TileType.Teleportation];

        if (newDistance > context.maxMovePoints) return;

        const currentDistance = context.dist.get(sourceKey);
        if (currentDistance === undefined || newDistance < currentDistance) {
            context.dist.set(sourceKey, newDistance);
        }
    }

    private relaxTeleportDestinationReachable(
        sourceKey: string,
        baseDistance: number,
        context: ReachableContext
    ): void {
        const destinationPos = context.teleportPairs.get(sourceKey);
        if (!destinationPos) return;

        const destKey = this.helper.composePositionKey(destinationPos);
        const destTile = context.tileMap.get(destKey);

        if (!destTile || !context.unvisited.has(destKey) || destTile.player) return;

        const newDistance = baseDistance + TILES_COST[TileType.Teleportation];
        if (newDistance > context.maxMovePoints) return;

        const currentDistance = context.dist.get(destKey);
        if (currentDistance === undefined || newDistance < currentDistance) {
            context.dist.set(destKey, newDistance);
        }
    }

    private relaxNormalNeighborReachable(
        key: string,
        tile: GameTile,
        baseDistance: number,
        currentOnShuttle: boolean,
        context: ReachableContext
    ): void {
        if (tile.player) return;

        const eff = this.helper.resolveEffectiveTileType(tile);
        if (eff === null) return;

        const neighborOnShuttle = context.shuttleTiles.has(key);
        const cost = this.calculateMovementCost(currentOnShuttle, neighborOnShuttle, eff);

        if (!Number.isFinite(cost)) return;

        const newDistance = baseDistance + cost;
        if (newDistance > context.maxMovePoints) return;

        const currentDistance = context.dist.get(key);
        if (currentDistance === undefined || newDistance < currentDistance) {
            context.dist.set(key, newDistance);
        }
    }

    private isTeleportationTile(tile: GameTile): boolean {
        return tile.type === TileType.Teleportation;
    }

    private calculateMovementCost(currentOnShuttle: boolean, neighborOnShuttle: boolean, effectiveType: TileType): number {
        if (currentOnShuttle && neighborOnShuttle) {
            return SHUTTLE_MOVEMENT_COST;
        }
        return TILES_COST[effectiveType];
    }

    private selectMinDistanceNode(unvisited: Set<string>, dist: Map<string, number>): string | null {
        let bestKey: string | null = null;
        let bestValue = Number.POSITIVE_INFINITY;

        unvisited.forEach(key => {
            const d = dist.get(key);
            if (d !== undefined && d < bestValue) {
                bestValue = d;
                bestKey = key;
            }
        });

        return bestKey;
    }

    private reconstructPath(
        startKey: string,
        goalKey: string,
        tileMap: Map<string, GameTile>,
        prev: Map<string, string | null>
    ): Vec2[] {
        const path: Vec2[] = [];
        let current: string | null = goalKey;

        while (current && current !== startKey) {
            const tile = tileMap.get(current);
            if (!tile) break;

            path.push(tile.position);
            current = prev.get(current) ?? null;
        }

        return path.reverse();
    }
}