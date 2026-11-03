import { FriendshipsModule } from '@app/modules/friendships/friendships.module';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [FriendshipsModule, UserStatisticsModule],
    providers: [RoomsService, GameAccessService],
    exports: [RoomsService, GameAccessService],
})
export class RoomsModule {}
