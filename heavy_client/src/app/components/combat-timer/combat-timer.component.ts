import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-combat-timer',
  imports: [TranslatePipe],
  templateUrl: './combat-timer.component.html',
  styleUrl: './combat-timer.component.scss'
})
export class CombatTimerComponent implements OnInit, OnDestroy {
  @Input() label: string = 'game.time';
  remaining: number = 0;

  private combatTimerTickSubscription: Subscription;

  constructor(private combatSocketService: CombatSocketService) {}

  ngOnInit(): void {
    this.combatTimerTickSubscription = this.combatSocketService.onCombatTimerTick().subscribe((payload: TimerTickPayload) => {
      this.remaining = payload.remaining;
    });
  }

  ngOnDestroy(): void {
    this.combatTimerTickSubscription.unsubscribe();
  }
}
