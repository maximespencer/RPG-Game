import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { Module } from '@nestjs/common';

@Module({
    providers: [SocketManagerService],
    exports: [SocketManagerService],
})
export class SocketManagerModule {}
