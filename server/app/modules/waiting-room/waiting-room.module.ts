import { WaitingRoomGateway } from '@app/gateway/waiting-room/waiting-room.gateway';
import { MapModule } from '@app/modules/map/map.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { VirtualPlayerModule } from '@app/modules/virtual-player/virtual-player.module';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { forwardRef, Module } from '@nestjs/common';

@Module({
    imports: [
        RoomsModule,
        MapModule,
        SocketManagerModule,
        forwardRef(() => VirtualPlayerModule)
    ],
    providers: [WaitingRoomGateway, WaitingRoomService, CharacterFormService],
})
export class WaitingRoomModule {}
