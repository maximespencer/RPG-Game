import { SANCTUARY_BONUS_NORMAL } from '@app/constants/sanctuary-bonus.const';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { ActionService } from '@app/services/action/action.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { InteractionContext, InteractionService } from '@app/services/interaction/interaction.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { SPACESHIP_BONUS_MOVES } from '@common/constants/tile-cost-consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { InteractionIntent } from '@common/interfaces/interaction-intent.interface';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Inject } from '@nestjs/common';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
@WebSocketGateway({ cors: true })
export class ActionGateway {
    @WebSocketServer()
    server: Server;
    @Inject(InteractionService) private readonly interactionService: InteractionService;

    constructor(
        private readonly actionService: ActionService,
        private readonly roomService: RoomsService,
        private readonly flagTransferService: FlagTransferService,
        private readonly eventEmitter: EventEmitter2,
        private readonly gameService: GameService,
    ) {}

    @SubscribeMessage(ActionEvents.InteractionIntent)
    // Routes one validated intent across the finite set of interaction types.
    // eslint-disable-next-line complexity
    handleInteractionIntent(
        @ConnectedSocket() client: Socket,
        @MessageBody() intent: InteractionIntent,
    ) {
        const context = this.interactionService.resolve(client.id, intent);
        if (!context) return this.rejectInteraction(client, 'Interaction invalide.');

        const sanctuary = context.target.items.find(item => item.sanctuaryId &&
            (item.type === ObjectType.FightSanctuary || item.type === ObjectType.HealingSanctuary));
        if (sanctuary) {
            if (!intent.sanctuaryMode) {
                return client.emit(ActionEvents.InteractionResolved, {
                    kind: 'sanctuaryChoice',
                    targetPosition: context.target.position,
                    sanctuaryType: sanctuary.type,
                    sanctuaryId: sanctuary.sanctuaryId,
                });
            }
            if (intent.sanctuaryMode !== SanctuaryMode.Normal && intent.sanctuaryMode !== SanctuaryMode.Gamble) {
                return this.rejectInteraction(client, 'Mode de sanctuaire invalide.');
            }
            if (this.hasUsedSanctuaryType(context, sanctuary.type)) {
                return this.rejectInteraction(client, 'Ce type de sanctuaire a déjà été utilisé.');
            }
            this.handleSanctuaryRequest({
                roomId: context.game.roomId,
                sanctuaryType: sanctuary.type,
                sanctuaryId: sanctuary.sanctuaryId,
                mode: intent.sanctuaryMode,
            });
            return this.completeInteraction(client, context, 'sanctuary');
        }

        if (context.target.player) return this.handlePlayerInteraction(client, context);

        if (context.target.type === TileType.ClosedDoor || context.target.type === TileType.OpenedDoor) {
            this.handleToggleDoorRequest({
                position: context.target.position,
                roomId: context.game.roomId,
                tileType: context.target.type,
            });
            return this.completeInteraction(client, context, 'door');
        }

        const currentTile = this.tileAtPlayer(context);
        const currentShuttle = currentTile?.items.some(item => item.type === ObjectType.Shuttle);
        const targetShuttle = context.target.items.some(item => item.type === ObjectType.Shuttle);
        if (currentShuttle && !targetShuttle && this.isValidUnboardTarget(context.target)) {
            context.game.bonusMovesRemaining = 0;
            this.eventEmitter.emit(ActionEvents.UnboardSpaceShip, {
                roomId: context.game.roomId,
                newPosition: context.target.position,
                moveType: MoveType.UnboardSpaceship,
            });
            return this.completeInteraction(client, context, 'unboardSpaceship');
        }
        if (!currentShuttle && targetShuttle) {
            context.game.bonusMovesRemaining = SPACESHIP_BONUS_MOVES;
            this.handleSpaceBoardingRequest({
                roomId: context.game.roomId,
                newPosition: context.target.position,
                moveType: MoveType.BoardedSpaceship,
            });
            return this.completeInteraction(client, context, 'boardSpaceship');
        }

        return this.rejectInteraction(client, 'Aucune interaction disponible sur cette case.');
    }

    @SubscribeMessage(ActionEvents.GetInteractionState)
    handleGetInteractionState(@ConnectedSocket() client: Socket, @MessageBody() roomId: string) {
        client.emit(ActionEvents.InteractionState, {
            actionablePositions: this.interactionService.getActionablePositions(client.id, roomId),
        });
    }

    private handlePlayerInteraction(client: Socket, context: InteractionContext) {
        const target = context.target.player;
        if (context.game.gameMode === GameType.Ctf && this.areTeamMates(context, target)) {
            if (!context.player.hasFlag && !target.hasFlag) {
                return this.rejectInteraction(client, 'Aucun drapeau à transférer.');
            }
            this.handleFlagTransferRequest({
                roomId: context.game.roomId,
                currPlayerName: context.player.character.characterName,
                targetPlayerName: target.character.characterName,
            });
            // A human response completes the interaction later. A virtual
            // teammate answers synchronously, so it can be completed now.
            if (target.isVirtual) return this.completeInteraction(client, context, 'flagTransfer');
            return;
        }

        const currentTile = this.tileAtPlayer(context);
        if (currentTile?.teleportationData?.sharedId &&
            currentTile.teleportationData.sharedId === context.target.teleportationData?.sharedId) {
            return this.rejectInteraction(client, 'Combat impossible entre deux extrémités du même téléporteur.');
        }
        this.eventEmitter.emit(CombatEvents.StartVirtualPlayerCombat, {
            roomId: context.game.roomId,
            combatRoomId: uuidv4(),
            attacker: { player: context.player, isOnIce: currentTile?.type === TileType.Ice },
            defender: { player: target, isOnIce: context.target.type === TileType.Ice },
            board: context.game.board,
        });
        return this.completeInteraction(client, context, 'combat');
    }

    private completeInteraction(client: Socket, context: InteractionContext, kind: string) {
        this.interactionService.consume(context.game);
        client.emit(ActionEvents.InteractionResolved, {
            kind,
            actionsRemaining: context.game.actionsRemaining,
        });
    }

    private rejectInteraction(client: Socket, message: string) {
        client.emit(ActionEvents.InteractionRejected, { message });
    }

    private tileAtPlayer(context: InteractionContext) {
        return context.game.board.tiles.find(tile =>
            tile.position.x === context.player.position?.x && tile.position.y === context.player.position?.y
        );
    }

    private areTeamMates(context: InteractionContext, target: Player): boolean {
        return context.game.teams?.some(team =>
            team.members.some(player => player.playerId === context.player.playerId) &&
            team.members.some(player => player.playerId === target.playerId)
        ) ?? false;
    }

    private isValidUnboardTarget(target: { type: TileType; player?: Player; items: { type: ObjectType }[] }): boolean {
        const allowedTypes = [TileType.Moon, TileType.Teleportation, TileType.OpenedDoor, TileType.Ice, TileType.Sky];
        return allowedTypes.includes(target.type) && !target.player &&
            !target.items.some(item => item.type === ObjectType.Shuttle ||
                item.type === ObjectType.FightSanctuary || item.type === ObjectType.HealingSanctuary);
    }

    private hasUsedSanctuaryType(context: InteractionContext, sanctuaryType: ObjectType): boolean {
        return Object.entries(context.game.sanctuaryStates ?? {}).some(([sanctuaryId, state]) =>
            state.player.playerId === context.player.playerId && context.game.board.tiles.some(tile =>
                tile.items.some(item => item.sanctuaryId === sanctuaryId && item.type === sanctuaryType)
            )
        );
    }

    handleSanctuaryRequest(@MessageBody() data: {
        roomId: string,
        sanctuaryType: ObjectType,
        sanctuaryId: string,
        mode: string
    }) {

        const { roomId, sanctuaryType, sanctuaryId, mode } = data;
        const game = this.roomService.findGameByRoomId(roomId);
        const currPlayer = game.currPlayer;
        const maxLifePoints = currPlayer.character.bonusPlus2 === AttributeEnum.Life ? BONUS_VALUE : DEFAULT_VALUE;

        let newLifePoints: number;
        let combatBonus: number;

        const oldLifePoints = currPlayer.nLifePoints;

        let logType: LogType;

        if (mode === SanctuaryMode.Normal) {
            if (sanctuaryType === ObjectType.HealingSanctuary) {
                newLifePoints = this.actionService.normalHealing(currPlayer, maxLifePoints);
                logType = LogType.HealthSanctuaryUsed;
            } else {
                combatBonus = SANCTUARY_BONUS_NORMAL;
                logType = LogType.CombatSanctuaryUsed;
            }
        }

        if (mode === SanctuaryMode.Gamble) {
            if (sanctuaryType === ObjectType.HealingSanctuary) {
                newLifePoints = this.actionService.doubleOrNothingHealing(currPlayer, maxLifePoints);
                logType = newLifePoints !== oldLifePoints
                    ? LogType.HealthSanctuaryGambleSuccess
                    : LogType.HealthSanctuaryGambleFail;

            } else {
                combatBonus = this.actionService.doubleOrNothingCombat();
                logType = combatBonus
                    ? LogType.CombatSanctuaryGambleSuccess
                    : LogType.CombatSanctuaryGambleFail;
            }
        }

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: logType,
            globalType: LogType.ActionLog,
        });

        this.actionService.useSanctuary(game, currPlayer, sanctuaryId, sanctuaryType, combatBonus);
        // A combat sanctuary does not calculate healing. Do not erase the
        // player's life points with an undefined value in that case.
        if (newLifePoints !== undefined) currPlayer.nLifePoints = newLifePoints;
        this.server.to(currPlayer.socketId).emit(ActionEvents.AcceptSanctuaryAction, { currPlayer });
        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, game.sanctuaryStates);
    }


    handleToggleDoorRequest(@MessageBody() data: { position: Vec2, roomId: string, tileType: TileType }) {

        const { position, roomId, tileType } = data;

        const game = this.roomService.findGameByRoomId(roomId);
        if (!game) return;

        const updatedBoard = this.actionService.toggleDoor(game, position, tileType);
        this.server.to(roomId).emit(ActionEvents.DoorToggled, { updatedBoard });
        this.eventEmitter.emit(GameStatsEvents.DoorUsed, roomId, position);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: tileType === TileType.OpenedDoor ? LogType.DoorClosed : LogType.DoorOpened,
            globalType: LogType.ActionLog,
        });
    }

    handleFlagTransferRequest(@MessageBody() data: { roomId: string, currPlayerName: string, targetPlayerName: string }) {

        const { roomId, currPlayerName, targetPlayerName } = data;

        const game = this.roomService.findGameByRoomId(roomId);
        if (!game) return;

        const { currPlayer, targetPlayer } = this.roomService.getPlayersForAction(game, currPlayerName, targetPlayerName);

        if (!currPlayer || !targetPlayer) return;

        if (!currPlayer.hasFlag && !targetPlayer.hasFlag) {
            return this.server.to(currPlayer.socketId).emit(ActionEvents.InvalidFlagTransfer);
        }

        if (targetPlayer.isVirtual) {
            return this.handleVirtualTransfer(game, currPlayer, targetPlayer);
        }

        this.createFlagTransferRequest(game, currPlayer, targetPlayer);
    }

    @SubscribeMessage(ActionEvents.RespondFlagTransfer)
    handleFlagTransferResponse(@ConnectedSocket() client: Socket, @MessageBody() data: {
        roomId: string,
        isGiving: boolean,
        currPlayerName: string,
        targetPlayerName: string,
        isAccepted: boolean
    }) {
        const { roomId, isAccepted } = data;

        const game = this.roomService.findGameByRoomId(roomId);
        if (!game) return;

        const pending = this.flagTransferService.getRequest(roomId);
        if (!pending || pending.currPlayerName !== data.currPlayerName ||
            pending.targetPlayerName !== data.targetPlayerName || pending.isGiving !== data.isGiving) return;
        const { currPlayerName, targetPlayerName, isGiving } = pending;

        const { currPlayer, targetPlayer } = this.roomService.getPlayersForAction(game, currPlayerName, targetPlayerName);
        if (!currPlayer || !targetPlayer || targetPlayer.socketId !== client.id) return;

        if (!isAccepted) {
            this.handleRefusedTransfer(game, currPlayer, targetPlayer);
            return this.completeFlagTransfer(game, currPlayer);
        }

        this.applyAcceptedTransfer(game, currPlayer, targetPlayer, isGiving);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [currPlayerName, targetPlayerName],
            type: LogType.FlagTransfered,
            globalType: LogType.GameLog
        });
        this.completeFlagTransfer(game, currPlayer);

    }

    handleSpaceBoardingRequest(@MessageBody() data: { roomId: string, newPosition: Vec2, moveType: MoveType }) {
        const { roomId, newPosition, moveType } = data;
        const game = this.roomService.findGameByRoomId(roomId);

        if (!game) return;
        this.gameService.updatePosition(game, newPosition);

        const board: GameBoard = game.board;
        this.server.to(roomId).emit(ActionEvents.BoardedSpaceship, { board, newPosition, moveType });

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [game.currPlayer.character.characterName],
            type: LogType.SpaceshipEmbark,
            globalType: LogType.ActionLog,
        });
    }

    private handleVirtualTransfer(game: Game, currPlayer: Player, targetPlayer: Player) {
        this.actionService.applyFlagTransfer(currPlayer, targetPlayer, currPlayer.hasFlag);

        this.notifyAcceptedTransfer(currPlayer, targetPlayer, true);

        currPlayer.isFrozen = false;
        this.server.to(game.roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);

        this.flagTransferService.clearRequest(game.roomId);

    }

    private createFlagTransferRequest(game: Game, currPlayer: Player, targetPlayer: Player) {
        const isGiving = currPlayer.hasFlag;

        this.flagTransferService.createRequest(
            game.roomId,
            currPlayer.character.characterName,
            targetPlayer.character.characterName,
            isGiving,
        );
        this.server.to(targetPlayer.socketId).emit(ActionEvents.RequestedFlagTransfer, {
            message: this.actionService.buildFlagRequestMessage(currPlayer.character.characterName, isGiving),
            currPlayerName: currPlayer.character.characterName,
            targetPlayerName: targetPlayer.character.characterName,
            isGiving,
        });

        currPlayer.isFrozen = true;
        this.server.to(game.roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);
    }

    private handleRefusedTransfer(game: Game, currPlayer: Player, targetPlayer: Player) {
        this.server.to(currPlayer.socketId).emit(
            ActionEvents.RefuseFlagTransfer,
            `${targetPlayer.character.characterName} a refusé ta demande de transfert de drapeau.`,
        );

        currPlayer.isFrozen = false;
        this.flagTransferService.clearRequest(game.roomId);
    }

    private applyAcceptedTransfer(game: Game, currPlayer: Player, targetPlayer: Player, isGiving: boolean) {
        this.actionService.applyFlagTransfer(currPlayer, targetPlayer, isGiving);

        this.notifyAcceptedTransfer(currPlayer, targetPlayer, false);

        currPlayer.isFrozen = false;
        this.server.to(game.roomId).emit(WaitingRoomEvents.PlayersUpdated, game.players);

        this.flagTransferService.clearRequest(game.roomId);
    }

    private notifyAcceptedTransfer(currPlayer: Player, targetPlayer: Player, isVirtual: boolean) {
        const message = isVirtual
            ? `${targetPlayer.character.characterName} a accepté ta demande.`
            : undefined;

        this.server.to(currPlayer.socketId).emit(ActionEvents.AcceptFlagTransfer, {
            message,
        });
    }

    private completeFlagTransfer(game: Game, requester: Player) {
        this.interactionService.consume(game);
        this.server.to(requester.socketId).emit(ActionEvents.InteractionResolved, {
            kind: 'flagTransfer',
            actionsRemaining: game.actionsRemaining,
        });
    }

}
