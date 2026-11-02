import { SHUTTLE_MOVEMENT_COST } from '@app/constants/shuttle-cost.const';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { CombatDecision } from '@app/interfaces/virtual-player/combat-decision.interface';
import { MoveDecision } from '@app/interfaces/virtual-player/move-decision.interface';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { VirtualPlayerTurnService } from '@app/services/virtual-player-turn/virtual-player-turn.service';
import { TILES_COST } from '@common/constants/tile-cost-consts';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';


/**
 * Context for movement execution
 */
interface MovementContext {
    roomId: string;
    game: Game;
    virtualPlayer: VirtualPlayer;
    moveDecision: MoveDecision;
    hasAction: boolean;
}

/**
 * State tracker for movement execution
 */
interface MovementState {
    hasAction: boolean;
    previousPosition: Vec2;
}

@Injectable()
@WebSocketGateway({ cors: true })
export class VirtualPlayerGateway {
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly roomsService: RoomsService,
        private readonly virtualPlayerTurnService: VirtualPlayerTurnService,
        private readonly eventEmitter: EventEmitter2,
        private readonly userStatisticsService: UserStatisticsService,
    ) {}

    @OnEvent(TurnEvents.VirtualPlayerTurnStarted)
    async handleVirtualPlayerTurn(data: { roomId: string; game: Game; virtualPlayer: VirtualPlayer }) {
        const { roomId, game, virtualPlayer } = data;

        await this.virtualPlayerTurnService.applyDecisionDelay();

        virtualPlayer.movesLeft = this.virtualPlayerTurnService.initializeTurn(virtualPlayer);
        virtualPlayer.hasAction = true;

        const shouldContinue = await this.executeTurnLoop(roomId, game, virtualPlayer);
        if (!shouldContinue) return;

        this.server.to(roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
        this.eventEmitter.emit(TurnEvents.EndTurn, { roomId, playerId: virtualPlayer.playerId });
    }

    @OnEvent(CombatEvents.VirtualPlayerCombatEnded)
    async handleVirtualPlayerCombatEnded(data: { roomId: string; playerId?: string }) {
        const game = this.roomsService.findGameByRoomId(data.roomId);
        if (!game || (data.playerId && game.currPlayer?.playerId !== data.playerId)) return;

        const virtualPlayer = game.currPlayer as VirtualPlayer;

        await this.virtualPlayerTurnService.applyPostCombatDelay();

        await this.executePostCombatMovement(data.roomId, game, virtualPlayer);

        this.eventEmitter.emit(TurnEvents.EndTurn, { roomId: data.roomId, playerId: virtualPlayer.playerId });
    }

    @OnEvent(TurnEvents.VirtualPlayerTurnEnded)
    handleVirtualPlayerCombatLost(data: { roomId: string; playerId?: string }) {
        this.eventEmitter.emit(TurnEvents.EndTurn, {
            roomId: data.roomId,
            playerId: data.playerId,
        });
    }

    private async executeTurnLoop(roomId: string, game: Game, virtualPlayer: VirtualPlayer): Promise<boolean> {
        while (this.virtualPlayerTurnService.shouldContinueTurn(virtualPlayer, virtualPlayer.hasAction)) {
            const decision = this.virtualPlayerTurnService.decideNextAction(
                game,
                virtualPlayer,
                virtualPlayer.hasAction
            );
            virtualPlayer.hasAction = !decision.usedAction;

            if (decision.type === VirtualPlayerDecisionType.Idle) {
                break;
            }

            if (decision.type === VirtualPlayerDecisionType.StartCombat) {
                await this.handleCombatDecision(roomId, game, decision as CombatDecision);
                return false;
            }

            if (decision.type === VirtualPlayerDecisionType.Move) {
                const shouldBreak = await this.handleMoveDecision(
                    roomId,
                    game,
                    virtualPlayer,
                    decision as MoveDecision
                );
                if (shouldBreak) break;
            }
        }

        return true;
    }

    private async executePostCombatMovement(roomId: string, game: Game, virtualPlayer: VirtualPlayer): Promise<void> {
        while (virtualPlayer.movesLeft > 0) {
            const decision = this.virtualPlayerTurnService.decideNextAction(game, virtualPlayer, false);

            if (decision.type === VirtualPlayerDecisionType.Idle) {
                break;
            }

            if (decision.type === VirtualPlayerDecisionType.Move) {
                const moveDecision = decision as MoveDecision;
                await this.executeMovement({ roomId, game, virtualPlayer, moveDecision, hasAction: false });

                if (moveDecision.path.length === 0) {
                    break;
                }
            }
        }
    }

    private async handleCombatDecision(
        roomId: string,
        game: Game,
        combatDecision: CombatDecision
    ): Promise<void> {
        await this.startCombat(roomId, game, combatDecision.attacker, combatDecision.defender);
    }

    private async handleMoveDecision(
        roomId: string,
        game: Game,
        virtualPlayer: VirtualPlayer,
        moveDecision: MoveDecision
    ): Promise<boolean> {
        await this.executeMovement({ roomId, game, virtualPlayer, moveDecision, hasAction: virtualPlayer.hasAction });

        const shouldBreak = (moveDecision.remainingMoves < 0 ||
            virtualPlayer.movesLeft < 0 ||
            moveDecision.path.length === 0) &&
            !virtualPlayer.hasAction;

        return shouldBreak;
    }

    private async executeMovement(context: MovementContext): Promise<boolean> {
        const { roomId, game, virtualPlayer, moveDecision } = context;

        const state: MovementState = {
            hasAction: context.hasAction,
            previousPosition: structuredClone(virtualPlayer.position)
        };

        virtualPlayer.hasAction = !moveDecision.usedAction;
        state.hasAction = !moveDecision.usedAction;

        // Unboards before moving if necessary
        if (this.positionsEqual(moveDecision.unboardedShuttle, virtualPlayer.position)) {
            state.hasAction = this.handleUnboardShuttle(virtualPlayer);
        }

        // Process each step in the path
        for (let i = 0; i < moveDecision.path.length; i++) {
            const step = moveDecision.path[i];
            const tile = this.findTileAtPosition(game, step);
            if (!tile) break;

            const shouldStop = await this.processMovementStep(
                { roomId, game, virtualPlayer, moveDecision, hasAction: state.hasAction },
                state,
                tile,
                step,
                i
            );

            if (shouldStop) return state.hasAction;
        }

        await this.finalizeMovement(context);

        return state.hasAction;
    }

    private async processMovementStep(
        context: MovementContext,
        state: MovementState,
        tile: GameTile,
        step: Vec2,
        stepIndex: number
    ): Promise<boolean> {
        const { roomId, game, virtualPlayer, moveDecision } = context;

        // Opens door before move
        if (this.positionsEqual(moveDecision.doorOpened, tile.position)) {
            await this.changeDoorState(game, moveDecision.doorOpened, roomId);
            state.hasAction = false;
        }

        // Executes move
        this.virtualPlayerTurnService.executeStep(game, step, virtualPlayer);
        this.server.to(roomId).emit(GameEvents.BoardUpdated, game.board);

        // Handles shuttle boarding/unboarding
        state.hasAction = this.handleShuttleInteractions(virtualPlayer, moveDecision, tile, state.hasAction);

        // Calculates and applies movement cost
        this.applyMovementCost(virtualPlayer, tile, moveDecision);

        // Closes door after move
        if (stepIndex !== 0) {
            state.previousPosition = moveDecision.path[stepIndex - 1];
        }
        if (this.positionsEqual(moveDecision.doorClosed, state.previousPosition)) {
            await this.changeDoorState(game, moveDecision.doorClosed, roomId);
            state.hasAction = false;
        }

        // Checks if CTF victory
        const isGameOver = await this.checkCtfVictory(roomId, game, virtualPlayer);
        if (isGameOver) return true;

        await this.virtualPlayerTurnService.applyMoveStepDelay();
        return false;
    }

    private handleShuttleInteractions(
        virtualPlayer: VirtualPlayer,
        moveDecision: MoveDecision,
        tile: GameTile,
        hasAction: boolean
    ): boolean {
        let updatedHasAction = hasAction;

        if (this.positionsEqual(moveDecision.boardedShuttle, tile.position)) {
            updatedHasAction = this.handleBoardShuttle(virtualPlayer);
        }

        if (this.positionsEqual(moveDecision.unboardedShuttle, tile.position)) {
            updatedHasAction = this.handleUnboardShuttle(virtualPlayer);
        }

        return updatedHasAction;
    }

    private applyMovementCost(virtualPlayer: VirtualPlayer, tile: GameTile, moveDecision: MoveDecision): void {
        const isSkyTile = tile.type === TileType.Sky;
        const isShuttleMovement = (virtualPlayer.isOnShuttle || moveDecision.unboardedShuttle) && isSkyTile;
        const tileCost = isShuttleMovement ? SHUTTLE_MOVEMENT_COST : TILES_COST[tile.type];

        virtualPlayer.movesLeft -= tileCost;
    }

    private async checkCtfVictory(roomId: string, game: Game, virtualPlayer: VirtualPlayer): Promise<boolean> {
        if (!virtualPlayer.hasFlag) return false;

        const isVictory = this.virtualPlayerTurnService.checkCtfVictory(game, virtualPlayer);
        if (!isVictory) return false;

        const winningTeam = game.teams?.find((team) => team.members.some((player) => player.playerId === virtualPlayer.playerId));
        if (!winningTeam) return false;

        await this.userStatisticsService.completeGame(game, winningTeam.members.map((player) => player.playerId));

        // The end-of-game duration (3.5.5.2) runs until now.
        this.eventEmitter.emit(GameStatsEvents.GameEndedTime, roomId, new Date());
        this.server.to(roomId).emit('gameOverCTF', virtualPlayer);
        this.roomsService.deleteGame(roomId);
        return true;
    }

    private async finalizeMovement(context: MovementContext): Promise<void> {
        const { roomId, game, virtualPlayer, moveDecision } = context;

        if (moveDecision.isOnShuttle) {
            virtualPlayer.isOnShuttle = moveDecision.isOnShuttle;
        }

        if (moveDecision.pickUpFlag && moveDecision.path.length > 0) {
            await this.handleFlagPickup(roomId, game, virtualPlayer, moveDecision);
        } else {
            await this.virtualPlayerTurnService.applyAfterActionDelay();
        }
    }

    private async handleFlagPickup(
        roomId: string,
        game: Game,
        virtualPlayer: VirtualPlayer,
        moveDecision: MoveDecision
    ): Promise<void> {
        const finalPos = moveDecision.path[moveDecision.path.length - 1];
        const flagPickedUp = this.virtualPlayerTurnService.pickUpFlag(game, virtualPlayer, finalPos);

        if (flagPickedUp) {
            this.eventEmitter.emit(GameStatsEvents.FlagHolder, game.roomId, virtualPlayer.playerId);
            this.server.to(roomId).emit(GameEvents.BoardUpdated, game.board);
        }

        await this.virtualPlayerTurnService.applyAfterActionDelay();
    }

    private async startCombat(
        roomId: string,
        game: Game,
        attacker: VirtualPlayer,
        defender: Player
    ): Promise<void> {
        await this.virtualPlayerTurnService.applyAfterActionDelay();

        const combatRoomId = `combat-${roomId}-${Date.now()}`;

        this.eventEmitter.emit(CombatEvents.StartVirtualPlayerCombat, {
            roomId,
            combatRoomId,
            attacker: { player: attacker, choice: undefined, isOnIce: false },
            defender: { player: defender, choice: undefined, isOnIce: false },
            board: game.board,
        });
    }

    private async changeDoorState(game: Game, doorPosition: Vec2, roomId: string): Promise<void> {
        this.virtualPlayerTurnService.toggleDoor(game, doorPosition);
        this.server.to(roomId).emit(GameEvents.BoardUpdated, game.board);
        await this.virtualPlayerTurnService.applyDoorDelay();
    }

    private handleBoardShuttle(virtualPlayer: VirtualPlayer): boolean {
        if (!virtualPlayer.isOnShuttle) {
            virtualPlayer.isOnShuttle = true;
            return false;
        }
        virtualPlayer.isOnShuttle = true;
        return true;
    }

    private handleUnboardShuttle(virtualPlayer: VirtualPlayer): boolean {
        if (virtualPlayer.isOnShuttle) {
            virtualPlayer.isOnShuttle = false;
            return true;
        }
        virtualPlayer.isOnShuttle = false;
        return false;
    }

    private findTileAtPosition(game: Game, position: Vec2): GameTile | undefined {
        return game.board.tiles.find(
            (tile) => tile.position.x === position.x && tile.position.y === position.y
        );
    }

    private positionsEqual(firstPos?: Vec2, secondPos?: Vec2): boolean {
        return !!firstPos && !!secondPos && firstPos.x === secondPos.x && firstPos.y === secondPos.y;
    }
}
