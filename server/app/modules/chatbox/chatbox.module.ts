import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule, PresenceModule],
    providers: [ChatboxGateway],
})
export class ChatboxModule {}
