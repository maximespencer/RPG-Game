import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MoveType } from '@common/enums/move-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { FlagTransferRefusal } from '@common/interfaces/flag-transfer-refusal.interface';

@Injectable({
    providedIn: 'root',
})
export class ActionSocketService {
    constructor(private socketClientService: SocketClientService) {}

    sendInteraction(roomId: string, targetPosition: Vec2): void {
        this.socketClientService.send(ActionEvents.InteractionIntent, { roomId, targetPosition });
    }

    onInteractionResolved() {
        return this.socketClientService.onObservable<{
            kind: string;
            actionsRemaining?: number;
        }>(ActionEvents.InteractionResolved);
    }

    onInteractionRejected() {
        return this.socketClientService.onObservable<{ message: string }>(ActionEvents.InteractionRejected);
    }

    requestInteractionState(roomId: string): void {
        this.socketClientService.send(ActionEvents.GetInteractionState, roomId);
    }

    onInteractionState() {
        return this.socketClientService.onObservable<{ actionablePositions: Vec2[] }>(ActionEvents.InteractionState);
    }

    sendToggleDoor(position: Vec2, roomId: string, tileType: TileType): void {
        this.socketClientService.send(ActionEvents.ToggleDoor, { position, roomId, tileType });
    }

    sendFlagTransferRequest(roomId: string, currPlayerName: string, targetPlayerName: string) {
        this.socketClientService.send(ActionEvents.RequestFlagTransfer, { roomId, currPlayerName, targetPlayerName });
    }

    sendFlagTransferResponse(roomId: string, isGiving: boolean, currPlayerName: string, targetPlayerName: string, isAccepted: boolean,) {
        this.socketClientService.send(ActionEvents.RespondFlagTransfer, {
            roomId,
            isGiving,
            currPlayerName,
            targetPlayerName,
            isAccepted,
        });
    }

    onToggleDoor() {
        return this.socketClientService.onObservable<{ updatedBoard: GameBoard }>(ActionEvents.DoorToggled);
    }

    onRequestFlagTransfer() {
        return this.socketClientService.onObservable<{ currPlayerName: string, targetPlayerName: string, isGiving: boolean }>
            (ActionEvents.RequestedFlagTransfer);
    }

    onAcceptFlagRequest() {
        return this.socketClientService.onObservable<void>(ActionEvents.AcceptFlagTransfer);
    }

    onRefuseFlagRequest() {
        return this.socketClientService.onObservable<FlagTransferRefusal>(ActionEvents.RefuseFlagTransfer);
    }

    sendBoardSpaceship(roomId: string, newPosition: Vec2, moveType: MoveType) {
        this.socketClientService.send(ActionEvents.BoardSpaceship, { roomId, newPosition, moveType });
    }

    onSpaceShipBoarded() {
        return this.socketClientService.onObservable<{ board: GameBoard, newPosition: Vec2, moveType: MoveType }>(ActionEvents.BoardedSpaceship);
    }

    onInvalidFlagTransfer() {
        return this.socketClientService.onObservable<void>(ActionEvents.InvalidFlagTransfer);
    }

    sendUnBoardSpaceship(roomId: string, newPosition: Vec2, moveType: MoveType) {
        this.socketClientService.send(ActionEvents.UnboardSpaceShip, { roomId, newPosition, moveType });
    }

    onSpaceShipUnBoarded() {
        return this.socketClientService.onObservable<{ board: GameBoard, newPosition: Vec2, moveType: MoveType }>(ActionEvents.UnboardedSpaceship);
    }
}
