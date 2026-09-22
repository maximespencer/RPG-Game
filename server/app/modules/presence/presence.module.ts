import { PresenceGateway } from '@app/gateway/presence/presence.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [AuthModule],
    providers: [SessionPresenceService, PresenceGateway],
    exports: [SessionPresenceService],
})
export class PresenceModule {}
