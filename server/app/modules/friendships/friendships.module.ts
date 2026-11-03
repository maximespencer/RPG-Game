import { FriendshipsController } from '@app/controllers/friendships/friendships.controller';
import { AuthModule } from '@app/modules/auth/auth.module';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { FriendshipsRepository } from '@app/services/friendships/friendships.repository';
import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { BlocksService } from '@app/services/blocks/blocks.service';
import { BlocksController } from '@app/controllers/blocks/blocks.controller';
import { Module } from '@nestjs/common';

@Module({
    imports: [AuthModule, SupabaseAdminModule, PresenceModule],
    controllers: [BlocksController, FriendshipsController],
    providers: [FriendshipsRepository, FriendshipsService, BlocksService],
    exports: [FriendshipsService, BlocksService],
})
export class FriendshipsModule {}
