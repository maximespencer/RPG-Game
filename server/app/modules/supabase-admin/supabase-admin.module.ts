import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { Module } from '@nestjs/common';

@Module({
    providers: [SupabaseAdminService],
    exports: [SupabaseAdminService],
})
export class SupabaseAdminModule {}
