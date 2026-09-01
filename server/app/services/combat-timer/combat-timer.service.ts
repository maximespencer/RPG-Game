import { Timer } from '@app/interfaces/timer.interface';
import { TIMER_INTERVAL_MS } from '@common/constants/time.consts';
import { Injectable } from '@nestjs/common';

/** Service that manages timers specifically for combat rooms. */
@Injectable()
export class CombatTimerService {
    private combatTimers: Map<string, Timer> = new Map();
    private combatTickCallbacks: Map<string, (remaining: number) => void> = new Map();

    /** Starts a combat timer for a specific combat room. */
    startCombatTimer(combatRoomId: string, duration: number, onEnd: () => void) {
        this.stopCombatTimer(combatRoomId);

        const combatTimer: Timer = {
            remainingTime: duration,
            isPaused: false,
            onEnd,
            intervalId: null,
        };

        const initialTickCb = this.combatTickCallbacks.get(combatRoomId);
        if (initialTickCb) initialTickCb(combatTimer.remainingTime);

        combatTimer.intervalId = setInterval(() => {
            combatTimer.remainingTime -= 1;

            if (combatTimer.remainingTime < 0) {
                this.stopCombatTimer(combatRoomId);
                onEnd();
                return;
            }

            const tickCb = this.combatTickCallbacks.get(combatRoomId);
            if (tickCb) tickCb(combatTimer.remainingTime);
        }, TIMER_INTERVAL_MS);

        this.combatTimers.set(combatRoomId, combatTimer);
    }

    /** Registers a callback for each tick of a combat timer. */
    onCombatTick(combatRoomId: string, callback: (remaining: number) => void) {
        this.combatTickCallbacks.set(combatRoomId, callback);
    }

    /** Stops and clears a combat timer for a specific room. */
    stopCombatTimer(combatRoomId: string) {
        const combatTimer = this.combatTimers.get(combatRoomId);
        if (!combatTimer) return;

        clearInterval(combatTimer.intervalId);
        this.combatTimers.delete(combatRoomId);
        this.combatTickCallbacks.delete(combatRoomId);
    }

}
