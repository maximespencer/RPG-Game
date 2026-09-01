import { VirtualPlayerMainMoveGoal } from '@app/enums/virtual-player-goal.enum';
import { CtfContext } from '@app/interfaces/ctf-context.interface';
import { VirtualPlayerStrategy } from '@app/interfaces/virtual-player/virtual-player-strategy.interface';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { GameType } from '@common/enums/game-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class DefensiveVirtualPlayerService implements VirtualPlayerStrategy {
    constructor(private readonly utils: VirtualPlayerUtilitiesService) {}

    /**
     * Main entry point for defensive virtual player behavior.
     *
     * Redirects to the correct defensive logic depending on the game mode:
     * - Classic mode: run classic defensive behavior.
     * - CTF mode: run flag-aware defensive behavior.
     */
    decide(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        if (game.gameMode === GameType.Ctf) {
            return this.decideCtf(game, virtualPlayer, maxMoves, hasAction);
        }
        return this.decideClassic(game, virtualPlayer, maxMoves, hasAction);
    }

    /**
     * Classic defensive logic:
     * - Identify the closest enemy based on movement cost.
     * - Compute the safest reachable tile that maximizes the enemy's cost to reach the virtual player.
     * - Move toward that safe tile.
     *
     * Goal: create distance and choose terrain that makes chasing difficult.
     */
    private decideClassic(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        const enemy = this.utils.findClosestEnemyByCost(game, virtualPlayer);
        if (!enemy?.position || !virtualPlayer.position) return this.utils.idle();

        const safeTile = this.utils.findSafestTileAwayFromEnemy(game, enemy.position, virtualPlayer.position, maxMoves);

        return this.utils.moveTowards(game, virtualPlayer, safeTile, {
            maxMoves,
            hasAction,
            wantsFlagPickup: false,
            goal: VirtualPlayerMainMoveGoal.Flee,
        });
    }

    /**
     * CTF defensive logic:
     *
     * Combat is only initiated in these specific cases:
     * 1. Has the flag and enemy is blocking the base -> attack to clear path.
     * 2. Ally has flag -> attack the closest enemy threatening the ally.
     *
     * Goal: defend your base and intercept enemy flag carriers.
     */
    private decideCtf(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        const pos = virtualPlayer.position;
        if (!pos) return this.utils.idle();

        const ctx: CtfContext = { game, virtualPlayer, pos, maxMoves, hasAction };
        // 1. If the virtual player carries the flag -> rush back to base.
        if (virtualPlayer.hasFlag) {
            return this.handleCarryingFlag(ctx);
        }

        // 2. Flag is on the ground -> go collect it (no combat).
        const carrier = this.utils.findFlagCarrier(game);
        if (!carrier) {
            return this.handleFlagOnGround(ctx);
        }

        return this.handleCarrierExists(ctx, carrier);
    }

    private handleCarryingFlag(ctx: CtfContext) {
        const { game, virtualPlayer, pos, maxMoves, hasAction } = ctx;
        const basePos = virtualPlayer.initPosition;
        if (!basePos) return this.utils.idle();

        const enemyOnBase = this.utils.findEnemyOnPosition(game, virtualPlayer, basePos);
        if (enemyOnBase && hasAction && this.utils.isAdjacent(pos, enemyOnBase.position)) {
            return this.utils.createCombatDecision(virtualPlayer, enemyOnBase);
        }

        return this.utils.moveTowards(game, virtualPlayer, basePos, { maxMoves, hasAction, wantsFlagPickup: false });
    }

    private handleFlagOnGround(ctx: CtfContext) {
        const { game, virtualPlayer, maxMoves, hasAction } = ctx;
        const flagPos = this.utils.findFlagTile(game);
        if (!flagPos) return this.utils.idle();

        return this.utils.moveTowards(game, virtualPlayer, flagPos, { maxMoves, hasAction, wantsFlagPickup: true });
    }

    private handleCarrierExists(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer } = ctx;
        if (!carrier.position) return this.utils.idle();

        const carrierIsEnemy = this.utils
            .findActiveEnemies(game, virtualPlayer)
            .some((enemy) => enemy.playerId === carrier.playerId);

        if (carrierIsEnemy) {
            return this.handleEnemyCarrier(ctx, carrier);
        }
        return this.handleAllyCarrier(ctx, carrier);
    }

    private handleEnemyCarrier(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer, maxMoves, hasAction } = ctx;
        const enemyBase = carrier.initPosition;

        if (!enemyBase) return this.utils.idle();

        return this.utils.moveTowards(game, virtualPlayer, enemyBase, { maxMoves, hasAction, wantsFlagPickup: false });
    }

    private handleAllyCarrier(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer, pos, maxMoves, hasAction } = ctx;

        const closestEnemy = this.utils.findClosestEnemyToPosition(game, virtualPlayer, carrier.position);

        if (closestEnemy?.position) {
            if (hasAction && this.utils.isAdjacent(pos, closestEnemy.position)) {
                return this.utils.createCombatDecision(virtualPlayer, closestEnemy);
            }
            return this.utils.moveTowards(game, virtualPlayer, closestEnemy.position, { maxMoves, hasAction, wantsFlagPickup: false });
        }

        return this.utils.moveTowards(game, virtualPlayer, carrier.position, { maxMoves, hasAction, wantsFlagPickup: false });
    }
}