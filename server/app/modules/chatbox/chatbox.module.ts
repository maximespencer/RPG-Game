import { ChatboxGateway } from '@app/gateway/chatbox/chatbox.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { ChatHistoryRepository } from '@app/services/chat-history/chat-history.repository';
import { FriendshipsModule } from '@app/modules/friendships/friendships.module';
import { Module } from '@nestjs/common';

@Module({
    imports: [SocketManagerModule, PresenceModule, RoomsModule, SupabaseAdminModule, AuthModule, FriendshipsModule],
    providers: [ChatboxGateway, ChatHistoryRepository],
    exports: [ChatHistoryRepository],
})
export class ChatboxModule {}
