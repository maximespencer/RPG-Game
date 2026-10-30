import { UserStatisticsController } from '@app/controllers/user-statistics/user-statistics.controller';
import { AuthModule } from '@app/modules/auth/auth.module';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { WalletModule } from '@app/modules/wallet/wallet.module';
import { UserStatisticsRepository } from '@app/services/user-statistics/user-statistics.repository';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [AuthModule, SupabaseAdminModule, WalletModule],
    controllers: [UserStatisticsController],
    providers: [UserStatisticsRepository, UserStatisticsService],
    exports: [UserStatisticsService],
})
export class UserStatisticsModule {}
