import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { UserStatisticsRepository } from '@app/services/user-statistics/user-statistics.repository';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [SupabaseAdminModule],
    providers: [UserStatisticsRepository, UserStatisticsService],
    exports: [UserStatisticsService],
})
export class UserStatisticsModule {}
