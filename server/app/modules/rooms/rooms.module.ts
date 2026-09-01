import { RoomsService } from '@app/services/rooms/rooms.service';
import { Module } from '@nestjs/common';

@Module({
    providers: [RoomsService],
    exports: [RoomsService],
})
export class RoomsModule {}
