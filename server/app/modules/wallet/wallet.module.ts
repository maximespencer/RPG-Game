import { WalletController } from '@app/controllers/wallet/wallet.controller';
import { AuthModule } from '@app/modules/auth/auth.module';
import { PresenceModule } from '@app/modules/presence/presence.module';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { WalletRepository } from '@app/services/wallet/wallet.repository';
import { WalletService } from '@app/services/wallet/wallet.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [AuthModule, SupabaseAdminModule, PresenceModule],
    controllers: [WalletController],
    providers: [WalletRepository, WalletService],
    exports: [WalletService],
})
export class WalletModule {}
