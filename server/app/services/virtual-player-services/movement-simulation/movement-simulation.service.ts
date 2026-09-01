/* eslint-disable max-lines */
import { SHUTTLE_MOVEMENT_COST } from '@app/constants/shuttle-cost.const';
import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';
import { MovementResolution } from '@app/interfaces/virtual-player/movement-resolution.interface';
import { SimulationConfig } from '@app/interfaces/virtual-player/simulation-config.interface';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { TILES_COST } from '@common/constants/tile-cost-consts';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';
/** THESE INTERFACES ARE USED IN THIS FILE ONLY 
 * TO REDUCE PARAMETERS IN FUNCTIONS AND IMPROVE READABILITY
*/
interface StepContext {
    game: Game;
    stepPos: Vec2;
    result: MovementResolution;
    goal: VirtualPlayerMainMoveGoal;
    onShuttle: boolean;
    justTeleported?: boolean;
}

interface StepResult {
    stop: boolean;
    remaining: number;
    onShuttle: boolean;
}

interface MovementCostContext {
    game: Game;
    stepPos: Vec2;
    originalTileType: TileType;
    effectiveTileType: TileType;
    result: MovementResolution;
    onShuttle: boolean;
    canUseAction: () => boolean;
}

interface CostCalculationContext {
    isShuttleTile: boolean;
    originalTileType: TileType;
    effectiveTileType: TileType;
    onShuttle: boolean;
    canUseAction: () => boolean;
    result: MovementResolution;
}

interface TeleportationState {
    justTeleportedFromSource: boolean;
    teleportPairs: Map<string, Vec2>;
}

interface TeleportStepResult {
    handled: boolean;
    skipToNext: boolean;
    stop: boolean;
    remaining: number;
    onShuttle: boolean;
}

interface TeleportHandlingContext {
    config: SimulationConfig;
    index: number;
    stepPos: Vec2;
    teleportState: TeleportationState;
    result: MovementResolution;
    onShuttle: boolean;
    canUseAction: () => boolean;
}

/**
 * Handles path simulation for virtual player movement
 */
@Injectable()
export class MovementSimulationService {

    constructor(private readonly helper: MovementHelperService) {}

    simulate(config: SimulationConfig): MovementResolution {
        const startPos = config.game.currPlayer.position;
        const result: MovementResolution = {
            path: [],
            usedAction: false,
            remainingMoves: config.maxMovePoints,
        };

        const canUseAction = () => config.hasAction && !result.usedAction;

        this.handleStartingDoorClosure(config.game, startPos, result, config.goal, canUseAction);

        let onShuttle = config.isOnShuttle;
        const teleportState: TeleportationState = {
            justTeleportedFromSource: false,
            teleportPairs: this.helper.buildTeleportPairMap(config.game.board.tiles),
        };

        let previousPosition = startPos;

        for (let i = 0; i < config.fullPath.length; i++) {
            const stepPos = config.fullPath[i];
            const wasOnShuttle = onShuttle;

            const teleportResult = this.tryHandleTeleportation({
                config,
                index: i,
                stepPos,
                teleportState,
                result,
                onShuttle,
                canUseAction,
            });

            if (teleportResult.handled) {
                if (teleportResult.skipToNext) {
                    previousPosition = stepPos;
                    teleportState.justTeleportedFromSource = true;
                    onShuttle = teleportResult.onShuttle;
                    continue;
                }

                result.remainingMoves = teleportResult.remaining;
                onShuttle = teleportResult.onShuttle;
                teleportState.justTeleportedFromSource = false;

                if (teleportResult.stop) break;

                previousPosition = stepPos;
                continue;
            }

            const stepContext: StepContext = {
                game: config.game,
                stepPos,
                result,
                goal: config.goal,
                onShuttle,
                justTeleported: teleportState.justTeleportedFromSource,
            };

            const stepResult = this.processStep(stepContext, canUseAction);

            result.remainingMoves = stepResult.remaining;
            onShuttle = stepResult.onShuttle;
            teleportState.justTeleportedFromSource = false;

            this.trackBoardingStatus(wasOnShuttle, onShuttle, stepPos, previousPosition, result);

            if (stepResult.stop) break;

            previousPosition = stepPos;
        }

        result.isOnShuttle = onShuttle;
        return result;
    }

    private tryHandleTeleportation(context: TeleportHandlingContext): TeleportStepResult {
        const { config, index, stepPos, teleportState, result, onShuttle, canUseAction } = context;
        const tile = this.helper.findTileAtPosition(config.game.board.tiles, stepPos);

        if (!this.isTeleportationTile(tile) || teleportState.justTeleportedFromSource) {
            if (teleportState.justTeleportedFromSource) {
                result.path.push(stepPos);
                return { handled: true, skipToNext: false, stop: false, remaining: result.remainingMoves, onShuttle };
            }
            return { handled: false, skipToNext: false, stop: false, remaining: result.remainingMoves, onShuttle };
        }

        if (this.isValidTeleportSequence(config, index, stepPos, teleportState.teleportPairs)) {
            if (onShuttle) {
                if (!canUseAction()) {
                    return { handled: true, skipToNext: false, stop: true, remaining: result.remainingMoves, onShuttle };
                }

                result.usedAction = true;
                result.unboardedShuttle = config.game.currPlayer.position;
            }

            result.path.push(stepPos);
            return { handled: true, skipToNext: true, stop: false, remaining: result.remainingMoves, onShuttle: false };
        }

        return this.processTeleportAsNormalStep(config, stepPos, result, onShuttle, canUseAction);
    }

    private isTeleportationTile(tile: GameTile | undefined): boolean {
        return tile?.type === TileType.Teleportation;
    }

    private isValidTeleportSequence(
        config: SimulationConfig,
        index: number,
        stepPos: Vec2,
        teleportPairs: Map<string, Vec2>
    ): boolean {
        const sourceKey = this.helper.composePositionKey(stepPos);
        const teleportDest = teleportPairs.get(sourceKey);
        const nextPos = config.fullPath[index + 1];

        return !!(nextPos && teleportDest && this.positionsMatch(nextPos, teleportDest));
    }

    private positionsMatch(pos1: Vec2, pos2: Vec2): boolean {
        return pos1.x === pos2.x && pos1.y === pos2.y;
    }

    private processTeleportAsNormalStep(
        config: SimulationConfig,
        stepPos: Vec2,
        result: MovementResolution,
        onShuttle: boolean,
        canUseAction: () => boolean
    ): TeleportStepResult {
        const stepContext: StepContext = {
            game: config.game,
            stepPos,
            result,
            goal: config.goal,
            onShuttle,
        };

        const stepResult = this.processStep(stepContext, canUseAction);

        return {
            handled: true,
            skipToNext: false,
            stop: stepResult.stop,
            remaining: stepResult.remaining,
            onShuttle: stepResult.onShuttle,
        };
    }

    /**
    * Handles closing a door at the starting position if conditions are met
    */
    private handleStartingDoorClosure(
        game: Game,
        startPos: Vec2,
        result: MovementResolution,
        goal: VirtualPlayerMainMoveGoal,
        canUseAction: () => boolean,
    ): void {
        const tile = this.helper.findTileAtPosition(game.board.tiles, startPos);
        const canCloseDoor = !result.doorOpened &&
            !result.doorClosed &&
            tile.type === TileType.OpenedDoor &&
            goal === VirtualPlayerMainMoveGoal.Flee;

        if (canCloseDoor && canUseAction()) {
            result.usedAction = true;
            result.doorClosed = startPos;
        }
    }

    /**
     * Processes a single step in the path
     * Returns wether to stop simulator, remaining move points and onShuttle status
     */
    private processStep(context: StepContext, canUseAction: () => boolean): StepResult {
        const { game, stepPos, result, goal, onShuttle, justTeleported } = context;
        const tile = this.helper.findTileAtPosition(game.board.tiles, stepPos);

        // Early exit if tile is invalid or occupied
        if (!tile || tile.player) {
            return { stop: true, remaining: result.remainingMoves, onShuttle };
        }

        if (this.isTeleportationTile(tile)) {
            return this.handleTeleportTileInStep(stepPos, result, onShuttle, justTeleported);
        }

        // Handle shuttle unboarding scenarios
        const unboardResult = this.handleShuttleUnboarding(tile, result, onShuttle, canUseAction);
        if (unboardResult.stop) {
            return unboardResult;
        }

        // Handle door opening
        const doorState = this.tryOpenDoor(stepPos, tile.type, result, canUseAction);
        if (doorState.blocked) {
            return { stop: true, remaining: result.remainingMoves, onShuttle: unboardResult.onShuttle };
        }

        // Calculate and apply movement cost
        const movementResult = this.applyMovementCost({
            game,
            stepPos,
            originalTileType: tile.type,
            effectiveTileType: doorState.tileType,
            result,
            onShuttle: unboardResult.onShuttle,
            canUseAction
        });

        if (movementResult.stop) {
            return movementResult;
        }

        // Handle door closing when fleeing
        if (this.shouldStopAtClosedDoor(stepPos, doorState.tileType, result, goal, canUseAction)) {
            return { stop: true, remaining: result.remainingMoves, onShuttle: movementResult.onShuttle };
        }

        result.path.push(stepPos);
        return { stop: false, remaining: result.remainingMoves, onShuttle: movementResult.onShuttle };
    }

    private handleTeleportTileInStep(
        stepPos: Vec2,
        result: MovementResolution,
        onShuttle: boolean,
        justTeleported?: boolean
    ): StepResult {
        if (!justTeleported) {
            return { stop: true, remaining: result.remainingMoves, onShuttle };
        }
        result.path.push(stepPos);
        return { stop: false, remaining: result.remainingMoves, onShuttle };
    }

    /**
     * Handles unboarding of shuttle
     * Updates action and remaining moves
     * Checks if should stop path
     */
    private handleShuttleUnboarding(
        tile: GameTile,
        result: MovementResolution,
        onShuttle: boolean,
        canUseAction: () => boolean
    ): StepResult {
        // Not on shuttle, no unboarding needed
        if (!onShuttle || tile.type === TileType.Sky) {
            return { stop: false, remaining: result.remainingMoves, onShuttle };
        }

        const needsUnboard = true;
        const needsDoorOpen = tile.type === TileType.ClosedDoor;

        // Need both unboard AND door open - impossible with one action
        if (needsUnboard && needsDoorOpen) {
            if (!canUseAction()) {
                return { stop: true, remaining: result.remainingMoves, onShuttle };
            }
            // Use action to unboard, but can't proceed through closed door
            result.usedAction = true;
            result.remainingMoves = -1;
            return { stop: true, remaining: result.remainingMoves, onShuttle: false };
        }

        // Only need to unboard (no closed door)
        if (needsUnboard) {
            if (!canUseAction()) {
                return { stop: true, remaining: result.remainingMoves, onShuttle };
            }
            result.usedAction = true;
            return { stop: false, remaining: result.remainingMoves, onShuttle: false };
        }

        return { stop: false, remaining: result.remainingMoves, onShuttle };
    }

    /**
     * Deduces movement cost
     */
    private applyMovementCost(context: MovementCostContext): StepResult {
        const { game, stepPos, originalTileType, effectiveTileType, result, onShuttle, canUseAction } = context;
        const isShuttleTile = this.helper.hasSkyTileWithShuttle(game.board.tiles, stepPos);

        // Calculate movement cost based on shuttle status
        const costResult = this.calculateMovementCost({
            isShuttleTile,
            originalTileType,
            effectiveTileType,
            onShuttle,
            canUseAction,
            result
        });

        // Check if we have enough movement points
        if (!Number.isFinite(costResult.cost) || result.remainingMoves < costResult.cost) {
            return { stop: true, remaining: result.remainingMoves, onShuttle };
        }

        result.remainingMoves -= costResult.cost;
        return { stop: false, remaining: result.remainingMoves, onShuttle: costResult.newOnShuttle };
    }

    /**
     * Calculates cost of movement on a tile
     */
    private calculateMovementCost(context: CostCalculationContext): { cost: number; newOnShuttle: boolean } {
        const { isShuttleTile, originalTileType, effectiveTileType, onShuttle, canUseAction, result } = context;

        // Boarding shuttle: Not on shuttle, stepping onto shuttle tile
        if (!onShuttle && isShuttleTile) {
            if (!canUseAction()) {
                return { cost: TILES_COST[effectiveTileType], newOnShuttle: false };
            }
            result.usedAction = true;
            result.isOnShuttle = true;
            return { cost: SHUTTLE_MOVEMENT_COST, newOnShuttle: true };
        }

        // Shuttle movement: Already on shuttle, moving to another sky tile
        if (onShuttle && originalTileType === TileType.Sky) {
            return { cost: SHUTTLE_MOVEMENT_COST, newOnShuttle: true };
        }

        // Normal movement
        return { cost: TILES_COST[effectiveTileType], newOnShuttle: false };
    }

    /**
     * Attempts to open a door
     */
    private tryOpenDoor(
        stepPos: Vec2,
        tileType: TileType,
        result: MovementResolution,
        canUseAction: () => boolean,
    ): { blocked: boolean; tileType: TileType } {
        if (tileType !== TileType.ClosedDoor) {
            return { blocked: false, tileType };
        }

        if (!canUseAction() || result.doorClosed) {
            return { blocked: true, tileType };
        }

        result.usedAction = true;
        result.doorOpened = stepPos;
        return { blocked: false, tileType: TileType.OpenedDoor };
    }

    /**
     * Checks if should stop to close a door when fleeing
     */
    private shouldStopAtClosedDoor(
        stepPos: Vec2,
        tileType: TileType,
        result: MovementResolution,
        goal: VirtualPlayerMainMoveGoal,
        canUseAction: () => boolean,
    ): boolean {
        const shouldCloseDoor = !result.doorOpened &&
            !result.doorClosed &&
            tileType === TileType.OpenedDoor &&
            goal === VirtualPlayerMainMoveGoal.Flee;

        if (!shouldCloseDoor) return false;

        if (!canUseAction()) return true;

        result.usedAction = true;
        result.doorClosed = stepPos;
        return false;
    }

    /**
     * Checks if boarded or unboarded a shuttle
     */
    private trackBoardingStatus(
        wasOnShuttle: boolean,
        onShuttle: boolean,
        stepPos: Vec2,
        previousPosition: Vec2,
        result: MovementResolution,
    ): void {
        if (!wasOnShuttle && onShuttle && !result.boardedShuttle) {
            result.boardedShuttle = { ...stepPos };
        } else if (wasOnShuttle && !onShuttle && !result.unboardedShuttle) {
            result.unboardedShuttle = { ...previousPosition };
        }
    }
}