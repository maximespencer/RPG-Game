import { PATH_NUMBER } from '@app/constants/consts';
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { MoveOptions } from '@app/interfaces/virtual-player/move-options.interface';
import { SimulationConfig } from '@app/interfaces/virtual-player/simulation-config.interface';
import { VirtualPlayerMovementService } from '@app/services/virtual-player-movement/virtual-player-movement.service';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class VirtualPlayerUtilitiesService {

    constructor(private readonly movementService: VirtualPlayerMovementService) {}

    /**
     * Returns an idle decision. Used when the virtual player cannot act or should remain inactive this turn.
     */
    idle() {
        return { type: VirtualPlayerDecisionType.Idle };
    }

    /**
     * Returns all active players except the virtual player itself.
     * Filters out inactive players and those without a position.
     */
    findActiveEnemies(game: Game, virtualPlayer: VirtualPlayer) {
        const isEnemy = (player: Player) => {
            if (game.gameMode === GameType.Classic) return true;

            const teamOf = (id: string) =>
                game.teams?.find(team => team.members.some(member => member.playerId === id))?.name;

            return teamOf(player.playerId) !== teamOf(virtualPlayer.playerId);
        };

        return game.players.filter(player =>
            player.isActive &&
            player.position &&
            player.playerId !== virtualPlayer.playerId &&
            isEnemy(player)
        );
    }

    /**
     * Finds the closest enemy using full path cost, not straight-line distance.
     * Returns null if the virtual player has no position or if no enemy is reachable.
     */
    findClosestEnemyByCost(game: Game, virtualPlayer: VirtualPlayer) {
        if (!virtualPlayer.position) return null;

        const enemies = this.findActiveEnemies(game, virtualPlayer);
        let bestEnemy: Player | null = null;
        let bestCost = Infinity;

        for (const enemy of enemies) {
            if (!enemy.position) continue;
            const cost = this.movementService.computePathCost(game, virtualPlayer.position, enemy.position);
            if (Number.isFinite(cost) && cost < bestCost) {
                bestCost = cost;
                bestEnemy = enemy;
            }
        }

        return bestEnemy;
    }

    /**
     * Finds an adjacent enemy that the virtual player can attack.
     * Returns the enemy player if one is adjacent, null otherwise.
     */
    findAdjacentEnemy(game: Game, virtualPlayer: VirtualPlayer) {
        if (!virtualPlayer.position) return null;

        const enemies = this.findActiveEnemies(game, virtualPlayer);

        for (const enemy of enemies) {
            if (!enemy.position) continue;

            const isAdjacent = this.movementService.checkIsAdjacent(
                virtualPlayer.position,
                enemy.position
            );

            if (isAdjacent) return enemy;
        }

        return null;
    }

    /**
     * Finds an enemy standing exactly on a specific position.
     * Used to detect if an enemy is blocking a base.
     */
    findEnemyOnPosition(game: Game, virtualPlayer: VirtualPlayer, targetPos: Vec2): Player | null {
        const enemies = this.findActiveEnemies(game, virtualPlayer);

        return enemies.find(enemy =>
            enemy.position?.x === targetPos.x &&
            enemy.position?.y === targetPos.y
        ) || null;
    }

    /**
     * Finds the closest enemy to a specific position based on path cost.
     * Used to identify the biggest threat near an ally carrier.
     */
    findClosestEnemyToPosition(game: Game, virtualPlayer: VirtualPlayer, targetPos: Vec2): Player | null {
        const enemies = this.findActiveEnemies(game, virtualPlayer);

        let closestEnemy: Player | null = null;
        let bestCost = Infinity;

        for (const enemy of enemies) {
            if (!enemy.position) continue;

            const cost = this.movementService.computePathCost(game, enemy.position, targetPos);
            if (Number.isFinite(cost) && cost < bestCost) {
                bestCost = cost;
                closestEnemy = enemy;
            }
        }

        return closestEnemy;
    }

    /**
     * Checks if two positions are adjacent (Manhattan distance of 1).
     */
    isAdjacent(pos1: Vec2, pos2: Vec2): boolean {
        return this.movementService.checkIsAdjacent(pos1, pos2);
    }

    /**
     * Creates a combat initiation decision.
     */
    createCombatDecision(attacker: VirtualPlayer, defender: Player) {
        return {
            type: VirtualPlayerDecisionType.StartCombat,
            attacker,
            defender,
        };
    }

    /**
     * Attempts to move the virtual player toward a target tile.
     * - Tries k different shortest paths (kPaths)
     * - Simulates traversal with remaining moves and possibly an action
     * - Returns the first viable movement
     * If none work, falls back to the best reachable tile that still brings the virtual player closer to the target.
     */
    moveTowards(game: Game, virtualPlayer: VirtualPlayer, targetPos: Vec2, opts: MoveOptions) {
        const startPos = virtualPlayer.position;
        const isOnShuttle = virtualPlayer.isOnShuttle ?? false;
        const candidates = this.movementService.computeKShortestPaths(
            game,
            startPos,
            targetPos,
            PATH_NUMBER,
        );

        for (const path of candidates) {
            const simulationConfig: SimulationConfig = {
                game,
                fullPath: path,
                maxMovePoints: opts.maxMoves,
                hasAction: opts.hasAction,
                goal: opts.goal,
                isOnShuttle,
            };
            const resolved = this.movementService.simulatePathTraversal(simulationConfig);

            if (resolved.path.length === 0 && !resolved.usedAction) continue;
            return this.buildMoveActionFromResolution(resolved, opts, targetPos);
        }

        const fallback = this.findOptimalReachableTile(
            game,
            startPos,
            targetPos,
            opts.maxMoves,
            'minimize',
        );

        if (fallback.x === startPos.x && fallback.y === startPos.y) {
            return this.idle();
        }

        const fallbackPath = this.movementService.computeShortestPath(game, startPos, fallback);
        const fallbackSimulationConfig: SimulationConfig = {
            game,
            fullPath: fallbackPath,
            maxMovePoints: opts.maxMoves,
            hasAction: opts.hasAction,
            goal: opts.goal,
            isOnShuttle,
        };
        const fallbackResolved = this.movementService.simulatePathTraversal(fallbackSimulationConfig);

        if (fallbackResolved.path.length === 0 && !fallbackResolved.doorOpened) {
            return this.idle();
        }

        return this.buildMoveActionFromResolution(fallbackResolved, opts, targetPos);
    }

    /**
     * Builds a movement decision from the resolved simulation data.
     * Handles the special case where the virtual player reaches the flag tile and should pick it up.
     */
    buildMoveActionFromResolution(resolved, opts: MoveOptions, targetPos: Vec2) {
        const end = resolved.path.at(-1);
        const reached = end && end.x === targetPos.x && end.y === targetPos.y;

        if (opts.wantsFlagPickup && reached) {
            return {
                type: VirtualPlayerDecisionType.Move,
                path: resolved.path,
                doorOpened: resolved.doorOpened,
                doorClosed: resolved.doorClosed,
                boardedShuttle: resolved.boardedShuttle,
                unboardedShuttle: resolved.unboardedShuttle,
                pickUpFlag: true,
                usedAction: resolved.usedAction,
                remainingMoves: resolved.remainingMoves,
                isOnShuttle: resolved.isOnShuttle,
            };
        }

        return {
            type: VirtualPlayerDecisionType.Move,
            path: resolved.path,
            doorOpened: resolved.doorOpened,
            doorClosed: resolved.doorClosed,
            boardedShuttle: resolved.boardedShuttle,
            unboardedShuttle: resolved.unboardedShuttle,
            remainingMoves: resolved.remainingMoves,
            usedAction: resolved.usedAction,
            isOnShuttle: resolved.isOnShuttle,
        };
    }

    /**
     * Returns the tile position containing the flag on the board, or null if no flag is present.
     */
    findFlagTile(game: Game) {
        const tile = game.board.tiles.find(
            tileElement => tileElement.items.some(item => item.type === ObjectType.Flag));
        return tile ? tile.position : null;
    }

    /**
     * Returns the player currently carrying the flag, or null if nobody is carrying it.
     */
    findFlagCarrier(game: Game) {
        return game.players.find(player => player.hasFlag) || null;
    }

    /**
     * Finds the safest reachable tile for the virtual player, defined as the tile that maximizes the enemy's path cost to reach it.
     */
    findSafestTileAwayFromEnemy(game: Game, enemyPos: Vec2, virtualPlayerPos: Vec2, maxMoves: number) {
        return this.findOptimalReachableTile(game, virtualPlayerPos, enemyPos, maxMoves, 'maximize');
    }

    /**
     * Fallback navigation: if the shortest path is blocked or impossible,
     * choose among reachable tiles the one that still gets the virtual player
     * closer to the target in terms of path cost.
     */
    findFallbackTargetTowards(game: Game, startPos: Vec2, targetPos: Vec2, maxMoves: number) {
        return this.findOptimalReachableTile(game, startPos, targetPos, maxMoves, 'minimize');
    }

    /**
     * Generic method to find the optimal reachable tile based on path cost optimization.
     * - 'minimize' to find closest tile, 'maximize' to find farthest tile
     */
    private findOptimalReachableTile(
        game: Game,
        startPos: Vec2,
        targetPos: Vec2,
        maxMoves: number,
        strategy: 'minimize' | 'maximize',
    ) {
        const reachable = this.movementService.computeReachableTiles(game, startPos, maxMoves);
        if (reachable.length === 0) return startPos;

        let bestPos = startPos;
        let bestCost = this.movementService.computePathCost(
            game,
            strategy === 'maximize' ? targetPos : startPos,
            strategy === 'maximize' ? startPos : targetPos,
        );

        for (const tile of reachable) {
            const cost = this.movementService.computePathCost(
                game,
                strategy === 'maximize' ? targetPos : tile.position,
                strategy === 'maximize' ? tile.position : targetPos,
            );

            const isImprovement = strategy === 'minimize'
                ? (Number.isFinite(cost) && cost < bestCost)
                : (Number.isFinite(cost) && cost > bestCost);

            if (isImprovement) {
                bestCost = cost;
                bestPos = tile.position;
            }
        }

        return bestPos;
    }
}
