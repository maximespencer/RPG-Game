import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule, PresenceModule, RoomsModule, AuthModule],
    providers: [ChatboxGateway],
})
export class ChatboxModule {}
