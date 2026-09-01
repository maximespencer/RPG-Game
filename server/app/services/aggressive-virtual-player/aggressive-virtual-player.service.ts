import { CtfContext } from '@app/interfaces/ctf-context.interface';
import { VirtualPlayerStrategy } from '@app/interfaces/virtual-player/virtual-player-strategy.interface';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { GameType } from '@common/enums/game-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AggressiveVirtualPlayerService implements VirtualPlayerStrategy {
    constructor(private readonly utilsService: VirtualPlayerUtilitiesService) {}

    /**
     * Entry point for aggressive virtual player behavior.
     *
     * Redirects to the appropriate logic depending on game mode:
     * - Classic: aggressively chase closest enemy.
     * - CTF: chase flag or carrier depending on situation.
     */
    decide(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        if (game.gameMode === GameType.Ctf) {
            return this.decideCtf(game, virtualPlayer, maxMoves, hasAction);
        }
        return this.decideClassic(game, virtualPlayer, maxMoves, hasAction);
    }

    /**
    * Classic aggressive behavior:
    * - If an enemy is adjacent -> attack immediately.
    * - Otherwise, find the closest enemy based on movement cost.
    * - Move directly toward that enemy using optimal path.
    *
    * Goal: close distance as fast as possible, ideally to start a combat.
    */
    private decideClassic(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        const adjacentEnemy = this.utilsService.findAdjacentEnemy(game, virtualPlayer);
        if (adjacentEnemy && hasAction) {
            return this.utilsService.createCombatDecision(virtualPlayer, adjacentEnemy);
        }

        const enemy = this.utilsService.findClosestEnemyByCost(game, virtualPlayer);
        if (!enemy?.position || !virtualPlayer.position) return this.utilsService.idle();

        return this.utilsService.moveTowards(game, virtualPlayer, enemy.position, {
            maxMoves,
            hasAction,
            wantsFlagPickup: false,
        });
    }

    /**
     * CTF aggressive behavior:
     *
     * Combat is only initiated in these specific cases:
     * 1. Chasing an enemy flag carrier -> attack when adjacent.
     * 2. Has the flag and enemy is blocking the base -> attack to clear path.
     * 3. Ally has flag -> attack the closest enemy threatening the ally.
     *
     * Goal: maximize offensive pressure and disrupt the enemy team.
     */
    private decideCtf(game: Game, virtualPlayer: VirtualPlayer, maxMoves: number, hasAction: boolean) {
        const pos = virtualPlayer.position;
        if (!pos) return this.utilsService.idle();

        const ctx: CtfContext = { game, virtualPlayer, pos, maxMoves, hasAction };

        // 1. If the virtual player carries the flag -> rush back to base.
        if (virtualPlayer.hasFlag) {
            return this.handleCarryingFlag(ctx);
        }

        // 2. If flag is on the ground -> go pick it up (no combat).
        const carrier = this.utilsService.findFlagCarrier(game);
        if (!carrier) {
            return this.handleFlagOnGround(ctx);
        }

        // 3. Check if the carrier is an enemy or an ally.
        return this.handleCarrierExists(ctx, carrier);
    }

    private handleCarryingFlag(ctx: CtfContext) {
        const { game, virtualPlayer, pos, maxMoves, hasAction } = ctx;
        const basePos = virtualPlayer.initPosition;
        if (!basePos) return this.utilsService.idle();

        const enemyOnBase = this.utilsService.findEnemyOnPosition(game, virtualPlayer, basePos);
        if (enemyOnBase && hasAction && this.utilsService.isAdjacent(pos, enemyOnBase.position)) {
            return this.utilsService.createCombatDecision(virtualPlayer, enemyOnBase);
        }

        return this.utilsService.moveTowards(game, virtualPlayer, basePos, { maxMoves, hasAction, wantsFlagPickup: false });
    }

    private handleFlagOnGround(ctx: CtfContext) {
        const { game, virtualPlayer, maxMoves, hasAction } = ctx;
        const flagPos = this.utilsService.findFlagTile(game);
        if (!flagPos) return this.utilsService.idle();

        return this.utilsService.moveTowards(game, virtualPlayer, flagPos, { maxMoves, hasAction, wantsFlagPickup: true });
    }

    private handleCarrierExists(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer } = ctx;
        if (!carrier.position) return this.utilsService.idle();

        const carrierIsEnemy = this.utilsService
            .findActiveEnemies(game, virtualPlayer)
            .some((enemy) => enemy.playerId === carrier.playerId);

        if (carrierIsEnemy) {
            // 4. Enemy carries the flag -> chase and attack when adjacent.
            return this.handleEnemyCarrier(ctx, carrier);
        }
        // 5. Ally carries the flag -> protect by chasing closest enemy to ally.
        return this.handleAllyCarrier(ctx, carrier);
    }

    private handleEnemyCarrier(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer, pos, maxMoves, hasAction } = ctx;

        if (hasAction && this.utilsService.isAdjacent(pos, carrier.position)) {
            return this.utilsService.createCombatDecision(virtualPlayer, carrier);
        }

        return this.utilsService.moveTowards(game, virtualPlayer, carrier.position, { maxMoves, hasAction, wantsFlagPickup: false });
    }

    private handleAllyCarrier(ctx: CtfContext, carrier: Player) {
        const { game, virtualPlayer, pos, maxMoves, hasAction } = ctx;

        const closestEnemy = this.utilsService.findClosestEnemyToPosition(game, virtualPlayer, carrier.position);

        if (closestEnemy?.position) {
            if (hasAction && this.utilsService.isAdjacent(pos, closestEnemy.position)) {
                return this.utilsService.createCombatDecision(virtualPlayer, closestEnemy);
            }
            return this.utilsService.moveTowards(game, virtualPlayer, closestEnemy.position, { maxMoves, hasAction, wantsFlagPickup: false });
        }

        return this.utilsService.moveTowards(game, virtualPlayer, carrier.position, { maxMoves, hasAction, wantsFlagPickup: false });
    }
}