import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-timer',
  templateUrl: './timer.component.html',
  styleUrls: ['./timer.component.scss']
})

export class TimerComponent implements OnInit, OnDestroy {
  @Input() label: string = 'Temps';
  remaining: number = 0;

  private timerTickSubscription: Subscription;

  constructor(private turnSocketService: TurnSocketService) {}

  ngOnInit(): void {
    this.timerTickSubscription = this.turnSocketService.onTimerTick().subscribe((payload: TimerTickPayload) => {
      this.remaining = payload.remaining;
    });
  }

  ngOnDestroy(): void {
    this.timerTickSubscription.unsubscribe();
  }
}
