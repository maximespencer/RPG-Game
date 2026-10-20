import { Injectable } from '@angular/core';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class ActionService {

  isWaitingForResponse: boolean = false;
  isSanctuaryAction: boolean = false;
  sanctuaryType: ObjectType;
  isFlagTransferAttempt = false;
  sanctuaryId: string;
  sanctuaryPosition: Vec2 | null = null;
  actionablePositions: Vec2[] = [];
  interactionStatePending = false;

  constructor(private actionSocketService: ActionSocketService) {}

  hasHandledActionRequest(context: ActionRequestContext): boolean {
    this.isWaitingForResponse = true;
    this.actionSocketService.sendInteraction(context.roomId, context.tile.position);
    return true;
  }
  reset() {
    this.isWaitingForResponse = false;
    this.isSanctuaryAction = false;
    this.isFlagTransferAttempt = false;
    this.sanctuaryId = '';
    this.sanctuaryPosition = null;
    this.actionablePositions = [];
    this.interactionStatePending = false;
  }

  prepareSanctuary(data: {
    targetPosition: Vec2;
    sanctuaryType: ObjectType;
    sanctuaryId: string;
  }) {
    this.isWaitingForResponse = false;
    this.isSanctuaryAction = true;
    this.sanctuaryPosition = data.targetPosition;
    this.sanctuaryType = data.sanctuaryType;
    this.sanctuaryId = data.sanctuaryId;
  }

  hasUsedSameTypeSanctuary(sanctuaryStates: Record<string, {
    active: boolean;
    activeRounds: number;
    player: Player;
  }>,
    player: Player,
    board: GameBoard,
    sanctuaryType: ObjectType): boolean {
    for (const sanctuaryId of Object.keys(sanctuaryStates)) {
      if (sanctuaryStates[sanctuaryId].player.playerId === player.playerId) {
        if (board.tiles.some(tile =>
          tile.items.some(item => item.sanctuaryId === sanctuaryId && item.type === sanctuaryType)
        )) {
          return true; // found one, return immediately
        }
      }
    }
    return false;
  }
  setInteractionState(positions: Vec2[]): void {
    this.actionablePositions = positions;
    this.interactionStatePending = false;
  }

  beginInteractionStateRequest(): void {
    this.interactionStatePending = true;
  }

  hasAvailableInteraction(): boolean {
    return this.interactionStatePending || this.actionablePositions.length > 0;
  }

}
