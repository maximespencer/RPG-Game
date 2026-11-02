import { AuthController } from '@app/controllers/auth/auth.controller';
import { PasswordResetController } from '@app/controllers/password-reset/password-reset.controller';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { SupabaseAdminModule } from '@app/modules/supabase-admin/supabase-admin.module';
import { AuthService } from '@app/services/auth/auth.service';
import { MailerService } from '@app/services/mailer/mailer.service';
import { PasswordResetService } from '@app/services/password-reset/password-reset.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [SupabaseAdminModule],
    controllers: [AuthController, PasswordResetController],
    providers: [AuthService, SupabaseAuthGuard, MailerService, PasswordResetService],
    exports: [AuthService, SupabaseAuthGuard],
})
export class AuthModule {}
