import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule, PresenceModule, RoomsModule],
    providers: [ChatboxGateway],
})
export class ChatboxModule {}
