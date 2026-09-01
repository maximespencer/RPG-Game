import { TimerService } from '@app/services/timer/timer.service';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

/** WebSocket gateway to broadcast turn timers to connected clients. */
@WebSocketGateway({ cors: true })
export class TurnGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server;

  constructor(private readonly timerService: TimerService) {}

  /** Initializes the gateway and overrides timer start to emit tick events. */
  afterInit() {
    const originalStartTimer = this.timerService.startTimer.bind(this.timerService);

    this.timerService.startTimer = (
      roomId: string,
      duration: number,
      onEnd: () => void,
    ) => {
      this.timerService.onTick(roomId, (remaining: number) => {
        this.server.to(roomId).emit(TurnEvents.TimerTick, { remaining });
      });

      originalStartTimer(roomId, duration, onEnd);
    };
  }
}
