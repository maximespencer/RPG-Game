import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { CombatDecision } from '@app/interfaces/virtual-player/combat-decision.interface';
import { IdleDecision } from '@app/interfaces/virtual-player/idle-decision.interface';
import { MoveDecision } from '@app/interfaces/virtual-player/move-decision.interface';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { GameService } from '@app/services/game/game.service';
import { GameDelayUtils } from '@app/utils/game-delay.utils';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export type TurnDecision = IdleDecision | MoveDecision | CombatDecision;

@Injectable()
export class VirtualPlayerTurnService {
    constructor(
        private readonly gameService: GameService,
        private readonly gameAiService: GameAiService,
        private eventEmitter: EventEmitter2,
    ) {}

    initializeTurn(virtualPlayer: VirtualPlayer): number {
        const hasSpeed = virtualPlayer.character.bonusPlus2 === AttributeEnum.Speed;
        return hasSpeed ? VIRTUAL_PLAYER_CONSTS.speedBonusPoints : VIRTUAL_PLAYER_CONSTS.baseMovePoints;
    }

    decideNextAction(game: Game, virtualPlayer: VirtualPlayer, hasAction: boolean) {
        const action = this.gameAiService.decideVirtualPlayerNextAction(game, virtualPlayer, virtualPlayer.movesLeft, hasAction);

        if (action.type === VirtualPlayerDecisionType.Idle) {
            return { type: VirtualPlayerDecisionType.Idle };
        }

        if (action.type === VirtualPlayerDecisionType.StartCombat) {
            return {
                type: VirtualPlayerDecisionType.StartCombat,
                attacker: action.attacker,
                defender: action.defender,
            };
        }

        return {
            type: VirtualPlayerDecisionType.Move,
            path: action.path,
            doorOpened: action.doorOpened,
            doorClosed: action.doorClosed,
            boardedShuttle: action.boardedShuttle,
            unboardedShuttle: action.unboardedShuttle,
            pickUpFlag: action.pickUpFlag,
            isOnShuttle: action.isOnShuttle,
            usedAction: action.usedAction,
            remainingMoves: action.remainingMoves,
        };
    }

    toggleDoor(game: Game, doorPosition: Vec2) {
        const doorTile = this.gameService.findTileFromPosition(doorPosition, game.board);
        if (!doorTile) return false;

        if (doorTile.type === TileType.ClosedDoor || doorTile.type === TileType.OpenedDoor) {
            this.eventEmitter.emit(GameStatsEvents.DoorUsed, game.roomId, doorPosition);
            doorTile.type =
                doorTile.type === TileType.ClosedDoor
                    ? TileType.OpenedDoor
                    : TileType.ClosedDoor;
            return true;
        }
        return false;
    }

    executeStep(game: Game, position: Vec2, virtualPlayer: VirtualPlayer) {
        if (!game.currPlayer || game.currPlayer.playerId !== virtualPlayer.playerId) return;
        this.eventEmitter.emit(GameStatsEvents.TileVisited, game.roomId, position, virtualPlayer.playerId);
        if (virtualPlayer.isOnShuttle) {
            this.gameService.handleMoveRide(game, position);
        } else {
            this.gameService.updatePosition(game, position);
        }
    }

    pickUpFlag(game: Game, player: Player, position: Vec2) {
        const flagTile = this.gameService.findTileFromPosition(position, game.board);
        if (this.gameService.tileHasitem(ObjectType.Flag, flagTile)) {
            const flag = flagTile.items.find(item => item.type === ObjectType.Flag);
            if (flag) flagTile.items.splice(flagTile.items.indexOf(flag));
            player.hasFlag = true;
            return true;
        }
        return false;
    }

    checkCtfVictory(game: Game, player: Player) {
        if (game.gameMode !== GameType.Ctf || !player.hasFlag) {
            return false;
        }

        return player.position.x === player.initPosition.x && player.position.y === player.initPosition.y;
    }

    shouldContinueTurn(virtualPlayer: VirtualPlayer, hasAction: boolean) {
        return virtualPlayer.movesLeft > 0 || hasAction;
    }

    async applyDecisionDelay() {
        await GameDelayUtils.delayRandom(VIRTUAL_PLAYER_CONSTS.decisionDelayMin, VIRTUAL_PLAYER_CONSTS.decisionDelayMax);
    }

    async applyDoorDelay() {
        await GameDelayUtils.delayRandom(VIRTUAL_PLAYER_CONSTS.doorOpenDelayMin, VIRTUAL_PLAYER_CONSTS.doorOpenDelayMax);
    }

    async applyMoveStepDelay() {
        await GameDelayUtils.delayRandom(VIRTUAL_PLAYER_CONSTS.moveStepDelayMin, VIRTUAL_PLAYER_CONSTS.moveStepDelayMax);
    }

    async applyAfterActionDelay() {
        await GameDelayUtils.delayRandom(VIRTUAL_PLAYER_CONSTS.afterActionDelayMin, VIRTUAL_PLAYER_CONSTS.afterActionDelayMax);
    }

    async applyPostCombatDelay() {
        await GameDelayUtils.delayRandom(VIRTUAL_PLAYER_CONSTS.closePopUpDelay, VIRTUAL_PLAYER_CONSTS.closePopUpDelay);
    }
}
