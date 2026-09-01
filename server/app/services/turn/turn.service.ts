import { RoomsService } from '@app/services/rooms/rooms.service';
import { TimerService } from '@app/services/timer/timer.service';
import { TRANSITION_TIME, TURN_DURATION } from '@common/constants/time.consts';
import { Player } from '@common/interfaces/player.interface';
import { Injectable } from '@nestjs/common';

/**
 * This service manages player turns, including transition and turn timers, in a game room.
 */
@Injectable()
export class TurnService {
    constructor(
        private readonly timerService: TimerService,
        private readonly roomsService: RoomsService,
    ) {}

    /** Starts a player's turn including the transition phase. */
    startPlayerTurn(
        roomId: string,
        onTransitionEnd: () => void,
        onTurnEnd: () => void
    ) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return null;

        this.timerService.stopTimer(roomId);

        this.timerService.startTimer(
            roomId,
            TRANSITION_TIME,
            () => {
                onTransitionEnd();
                this.startTurnPhase(roomId, onTurnEnd);
            },
        );
    }

    /** Starts the main turn timer for the player. */
    private startTurnPhase(roomId: string, onTurnEnd: () => void) {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game) return null;

        this.timerService.stopTimer(roomId);

        this.timerService.startTimer(
            roomId,
            TURN_DURATION,
            () => {
                onTurnEnd();
            },
        );
    }

    nextTurn(roomId: string): Player | null {
        const game = this.roomsService.findGameByRoomId(roomId);

        if (!game || game.players.length === 0) return null;

        if (!game.currPlayer) {
            game.currPlayer = game.players[0];
            return game.currPlayer;
        }

        const activePlayers = game.players.filter(player => player.isActive);

        if (activePlayers.length === 0) {
            game.currPlayer = null;
            return null;
        }

        if (!game.currPlayer) {
            game.currPlayer = activePlayers[0];
            return game.currPlayer;
        }
        const currentIndex = activePlayers.findIndex(player => player === game.currPlayer);

        if (currentIndex === -1) {
            game.currPlayer = activePlayers[0];
            return game.currPlayer;
        }

        const nextIndex = (currentIndex + 1) % activePlayers.length;
        game.currPlayer = activePlayers[nextIndex];

        return game.currPlayer;

    }
    
}
