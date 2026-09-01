import { MovementGateway } from '@app/gateway/movement/movement.gateway';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [
        GameModule,
        RoomsModule,
    ],
    providers: [MovementGateway],
})
export class MovementModule {}
