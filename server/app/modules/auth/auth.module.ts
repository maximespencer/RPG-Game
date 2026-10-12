import { AuthController } from '@app/controllers/auth/auth.controller';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { AuthService } from '@app/services/auth/auth.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [SupabaseAdminModule],
    controllers: [AuthController],
    providers: [AuthService],
    exports: [AuthService],
})
export class AuthModule {}
