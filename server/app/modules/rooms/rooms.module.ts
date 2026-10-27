import { FriendshipsModule } from '@app/modules/friendships/friendships.module';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [FriendshipsModule],
    providers: [RoomsService, GameAccessService],
    exports: [RoomsService, GameAccessService],
})
export class RoomsModule {}
