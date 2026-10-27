import { Injectable } from '@angular/core';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class ActionService {

  isWaitingForResponse: boolean = false;
  isFlagTransferAttempt = false;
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
    this.isFlagTransferAttempt = false;
    this.actionablePositions = [];
    this.interactionStatePending = false;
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
