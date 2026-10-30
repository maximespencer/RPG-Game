import { WaitingRoomGateway } from '@app/gateway/waiting-room/waiting-room.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { MapModule } from '@app/modules/map/map.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { VirtualPlayerModule } from '@app/modules/virtual-player/virtual-player.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { WalletModule } from '@app/modules/wallet/wallet.module';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { ChatboxModule } from '@app/modules/chatbox/chatbox.module';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { forwardRef, Module } from '@nestjs/common';

@Module({
    imports: [
        AuthModule,
        ChatboxModule,
        RoomsModule,
        MapModule,
        SocketManagerModule,
        UserStatisticsModule,
        WalletModule,
        forwardRef(() => VirtualPlayerModule)
    ],
    providers: [WaitingRoomGateway, WaitingRoomService, CharacterFormService],
})
export class WaitingRoomModule {}
