import { Injectable } from '@angular/core';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { ActionService } from '@app/services/game-actions/action.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { Team } from '@common/enums/team.enum';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { FlagTransferData } from '@common/interfaces/pending-transfer.interface';
import { Subscription } from 'rxjs';
import { FlagTransferRefusalReason } from '@common/interfaces/flag-transfer-refusal.interface';
import { TranslateService } from '@ngx-translate/core';

const FLAG_TRANSFER_REFUSAL_KEYS: Record<FlagTransferRefusalReason, string> = {
  [FlagTransferRefusalReason.Refused]: 'game.flagTransferRefused',
  [FlagTransferRefusalReason.Abandoned]: 'game.flagTransferAbandoned',
  [FlagTransferRefusalReason.TimedOut]: 'game.flagTransferTimedOut',
};

@Injectable({
  providedIn: 'root'
})
export class FlagTransferService {

  pendingTransfer: FlagTransferData | null = null;
  flagTransferRequestMessage: string | null = null;
  refuseMessage: string | null = null;

  constructor(
    private actionSocket: ActionSocketService,
    private gameCoordinator: GameCoordinatorService,
    private turnSocket: TurnSocketService,
    private actionService: ActionService,
    private translate: TranslateService
  ) {}

  accept() {
    if (!this.pendingTransfer) return;

    const roomId = this.gameCoordinator.roomId;
    if (!roomId) return;

    this.actionSocket.sendFlagTransferResponse(
      roomId,
      this.pendingTransfer.isGiving,
      this.pendingTransfer.currPlayerName,
      this.pendingTransfer.targetPlayerName,
      true
    );

    this.flagTransferRequestMessage = null;
    this.pendingTransfer = null;
  }

  refuse() {
    if (!this.pendingTransfer) return;

    const roomId = this.gameCoordinator.roomId;
    if (!roomId) return;

    this.actionSocket.sendFlagTransferResponse(
      roomId,
      this.pendingTransfer.isGiving,
      this.pendingTransfer.currPlayerName,
      this.pendingTransfer.targetPlayerName,
      false
    );

    this.flagTransferRequestMessage = null;
    this.pendingTransfer = null;
  }

  initListeners(subscriptions: Subscription) {
    subscriptions.add(
      this.actionSocket.onRequestFlagTransfer().subscribe((data) => {
        // The server sends the facts; the sentence is written in the user's language (3.8.1.6).
        this.flagTransferRequestMessage = this.translate.instant(
          data.isGiving ? 'game.flagTransferGiveRequest' : 'game.flagTransferTakeRequest',
          { name: data.currPlayerName }
        );
        this.pendingTransfer = {
          currPlayerName: data.currPlayerName,
          targetPlayerName: data.targetPlayerName,
          isGiving: data.isGiving
        };

      })
    );

    subscriptions.add(
      this.turnSocket.onTimerEnd().subscribe(() => {
        this.flagTransferRequestMessage = null;
        this.pendingTransfer = null;
      })
    );

    subscriptions.add(
      this.actionSocket.onAcceptFlagRequest().subscribe(() => {
        this.actionService.isFlagTransferAttempt = false;
        this.handleResponse();
      })
    );

    subscriptions.add(
      this.actionSocket.onRefuseFlagRequest().subscribe((refusal) => {
        this.actionService.isFlagTransferAttempt = false;
        this.flagTransferRequestMessage = null;
        this.refuseMessage = this.translate.instant(FLAG_TRANSFER_REFUSAL_KEYS[refusal.reason], { name: refusal.playerName });
        this.handleResponse();
      })
    );

    subscriptions.add(
      this.actionSocket.onInvalidFlagTransfer()
        .subscribe(() => {
          this.actionService.isFlagTransferAttempt = false;
          this.actionService.isWaitingForResponse = false;
          this.flagTransferRequestMessage = null;
          this.pendingTransfer = null;
          this.refuseMessage = 'game.flagTransferError';

        })
    );


  }

  clearRefuseMessage() {
    this.refuseMessage = null;
  }

  getTeamColor(teams: TeamInfo[], player: Player) {
    if (!teams || teams.length === 0) return null;
    const teamA = teams[0];
    const teamB = teams[1];
    if (teamA?.members.some((member) => member.playerId === player.playerId)) return Team.TeamA;
    if (teamB?.members.some((member) => member.playerId === player.playerId)) return Team.TeamB;
    return null;
  }

  private handleResponse() {
    this.actionService.isWaitingForResponse = false;
    this.gameCoordinator.decreaseAction();
    this.gameCoordinator.handleIfTurnShouldEnd(this.gameCoordinator.getAccessibleTiles());
  }

}
