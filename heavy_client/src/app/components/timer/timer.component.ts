import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-timer',
  imports: [TranslatePipe],
  templateUrl: './timer.component.html',
  styleUrls: ['./timer.component.scss']
})

export class TimerComponent implements OnInit, OnDestroy {
  @Input() label: string = 'game.time';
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
