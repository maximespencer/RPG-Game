import { MovementGateway } from '@app/gateway/movement/movement.gateway';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [
        GameModule,
        RoomsModule,
        UserStatisticsModule,
    ],
    providers: [MovementGateway],
})
export class MovementModule {}
