import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule],
    providers: [ChatboxGateway],
})
export class ChatboxModule {}
