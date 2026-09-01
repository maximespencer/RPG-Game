import { TurnGateway } from '@app/gateway/turn/turn.gateway';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { TimerModule } from '@app/modules/timer/timer.module';
import { TurnService } from '@app/services/turn/turn.service';
import { forwardRef, Module } from '@nestjs/common';

@Module({
    imports: [
        forwardRef(() => GameModule),
        RoomsModule,
        SocketManagerModule,
        TimerModule,
    ],
    providers: [TurnService, TurnGateway],
    exports: [TurnService],
})
export class TurnModule {}
