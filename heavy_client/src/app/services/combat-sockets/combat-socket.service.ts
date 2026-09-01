import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { Observable } from 'rxjs';

/** Service to communicate with the backend combat WebSocket. */
@Injectable({
  providedIn: 'root'
})
export class CombatSocketService {

  constructor(
    private socketClientService: SocketClientService
  ) {}


  /** Sends a request to start a combat between two players on a board. */
  startCombat(roomId: string, combatRoomId: string, attacker: CombatPlayer, defender: CombatPlayer, board: GameBoard) {
    this.socketClientService.send(CombatEvents.StartCombat, { roomId, combatRoomId, attacker, defender, board });
  }

  onFriendlyFireWarning(): Observable<string> {
    return this.socketClientService.onObservable<string>('FriendlyFireWarning');
  }

  /** Sends the player's choice (attack or defense) during combat. */
  makeChoice(combatRoomId: string, playerName: string, choice: CombatChoice) {
    this.socketClientService.send(CombatEvents.MakeChoice, { combatRoomId, playerName, choice });
  }

  /** Closes the combat popup and resumes normal gameplay. */
  closePopup(roomId: string) {
    this.socketClientService.send(CombatEvents.PopupClose, roomId);
  }

  /** Listens for the event when a combat has started. */
  onCombatStarted(): Observable<Combat> {
    return this.socketClientService.onObservable<Combat>(CombatEvents.CombatStarted);
  }

  /** Listens for a report of a combat round. */
  onCombatRoundReport(): Observable<{ combat: Combat; report: CombatRoundReport }> {
    return this.socketClientService.onObservable<{ combat: Combat; report: CombatRoundReport }>(
      CombatEvents.CombatRoundReport
    );
  }

  /** Listens for the event when a combat has ended. */
  onCombatEnded(): Observable<{
    combat: Combat;
    winner: Player | null;
    board: GameBoard;
    players: Player[];
    roomId: string;
  }> {
    return this.socketClientService.onObservable<{
      combat: Combat;
      winner: Player | null;
      board: GameBoard;
      players: Player[];
      roomId: string;
    }>(CombatEvents.CombatEnded);
  }

  /** Listens for the event when a new combat round starts. */
  onNewRound(): Observable<Combat> {
    return this.socketClientService.onObservable<Combat>(CombatEvents.NewRound);
  }

  /** Listens for combat timer tick updates. */
  onCombatTimerTick(): Observable<TimerTickPayload> {
    return this.socketClientService.onObservable<TimerTickPayload>(CombatEvents.CombatTimerTick);
  }
}
