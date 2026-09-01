import { Timer } from '@app/interfaces/timer.interface';
import { TIMER_INTERVAL_MS } from '@common/constants/time.consts';
import { Injectable } from '@nestjs/common';

/** Service that manages timers for game rooms, including start, pause, resume, and stop functionality. */
@Injectable()
export class TimerService {
    private timers: Map<string, Timer> = new Map();
    private tickCallbacks: Map<string, (remaining: number) => void> = new Map();

    /** Starts a timer for a room and calls a callback when it ends. */
    startTimer(roomId: string, duration: number, onEnd: () => void) {
        this.stopTimer(roomId);

        const timer: Timer = {
            remainingTime: duration,
            isPaused: false,
            onEnd,
            intervalId: null,
        };

        const initialTickCb = this.tickCallbacks.get(roomId);
        if (initialTickCb) initialTickCb(timer.remainingTime);

        timer.intervalId = setInterval(() => {
            if (timer.isPaused) return;

            timer.remainingTime -= 1;

            if (timer.remainingTime < 0) {
                this.stopTimer(roomId);
                onEnd();
                return;
            }

            const tickCb = this.tickCallbacks.get(roomId);
            if (tickCb) tickCb(timer.remainingTime);
        }, TIMER_INTERVAL_MS);

        this.timers.set(roomId, timer);
    }

    /** Registers a callback to be called on every tick of the timer. */
    onTick(roomId: string, callback: (remaining: number) => void) {
        this.tickCallbacks.set(roomId, callback);
    }

    /** Stops and clears the timer for a room. */
    stopTimer(roomId: string) {
        const timer = this.timers.get(roomId);
        if (!timer) return;
        clearInterval(timer.intervalId);
        this.timers.delete(roomId);
        this.tickCallbacks.delete(roomId);
    }

    /** Pauses the timer for a room. */
    pauseTimer(roomId: string) {
        const timer = this.timers.get(roomId);
        if (timer) timer.isPaused = true;
    }

    /** Resumes a paused timer for a room. */
    resumeTimer(roomId: string) {
        const timer = this.timers.get(roomId);
        if (timer) timer.isPaused = false;
    }

}
