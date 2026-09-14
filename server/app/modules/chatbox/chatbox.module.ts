import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule, AuthModule],
    providers: [ChatboxGateway],
})
export class ChatboxModule {}
