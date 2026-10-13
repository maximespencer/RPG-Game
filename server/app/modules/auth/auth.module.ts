import { AuthController } from '@app/controllers/auth/auth.controller';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { AuthService } from '@app/services/auth/auth.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [SupabaseAdminModule],
    controllers: [AuthController],
    providers: [AuthService, SupabaseAuthGuard],
    exports: [AuthService, SupabaseAuthGuard],
})
export class AuthModule {}
