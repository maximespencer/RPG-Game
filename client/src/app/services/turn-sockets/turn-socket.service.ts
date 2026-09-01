import { Injectable } from '@angular/core';
import { TurnCountdownPayload } from '@app/interfaces/turn-count-down-payload.interface';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { Observable } from 'rxjs';

/** Service to handle WebSocket events related to player turns. */
@Injectable({
  providedIn: 'root',
})
export class TurnSocketService {
  constructor(private socketClientService: SocketClientService) {}

  /** Returns an observable emitting the next turn countdown information. */
  onNextTurnCountdown(): Observable<TurnCountdownPayload> {
    return this.socketClientService.onObservable<TurnCountdownPayload>(TurnEvents.NextTurnCountdown);
  }

  /** Returns an observable emitting information when a turn starts. */
  onStartTurn(): Observable<string> {
    return this.socketClientService.onObservable<string>(TurnEvents.StartTurn);
  }

  /** Returns an observable emitting the remaining time for the turn timer. */
  onTimerTick(): Observable<TimerTickPayload> {
    return this.socketClientService.onObservable<TimerTickPayload>(TurnEvents.TimerTick);
  }

  /** Returns an observable informing that the turn has ended */
  onTimerEnd(): Observable<string> {
    return this.socketClientService.onObservable<string>(TurnEvents.TimerEnd);
  }


  /** Sends an event to end the current player's turn in a specific room. */
  endTurn(roomId: string) {
    this.socketClientService.send(TurnEvents.EndTurn, roomId);
  }
}