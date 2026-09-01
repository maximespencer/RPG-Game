import { SANCTUARY_BONUS_NORMAL } from '@app/constants/sanctuary-bonus.const';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { ActionService } from '@app/services/action/action.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
@WebSocketGateway({ cors: true })
export class ActionGateway {
    @WebSocketServer()
    server: Server;

    constructor(
        private readonly actionService: ActionService,
        private readonly roomService: RoomsService,
        private readonly flagTransferService: FlagTransferService,
        private readonly eventEmitter: EventEmitter2,
        private readonly gameService: GameService,
    ) {}

    @SubscribeMessage(ActionEvents.SanctuaryAction)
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
        currPlayer.nLifePoints = newLifePoints;
        this.server.to(currPlayer.socketId).emit(ActionEvents.AcceptSanctuaryAction, { currPlayer });
        this.server.to(roomId).emit(ActionEvents.SanctuariesUpdate, game.sanctuaryStates);
    }


    @SubscribeMessage(ActionEvents.ToggleDoor)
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

    @SubscribeMessage(ActionEvents.RequestFlagTransfer)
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
    handleFlagTransferResponse(@MessageBody() data: {
        roomId: string,
        isGiving: boolean,
        currPlayerName: string,
        targetPlayerName: string,
        isAccepted: boolean
    }) {
        const { roomId, isGiving, currPlayerName, targetPlayerName, isAccepted } = data;

        const game = this.roomService.findGameByRoomId(roomId);
        if (!game) return;

        const { currPlayer, targetPlayer } = this.roomService.getPlayersForAction(game, currPlayerName, targetPlayerName);
        if (!currPlayer || !targetPlayer) return;

        if (!isAccepted) {
            return this.handleRefusedTransfer(game, currPlayer, targetPlayer);
        }

        this.applyAcceptedTransfer(game, currPlayer, targetPlayer, isGiving);

        this.server.to(roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [currPlayerName, targetPlayerName],
            type: LogType.FlagTransfered,
            globalType: LogType.GameLog
        });

    }

    @SubscribeMessage(ActionEvents.BoardSpaceship)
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

}
