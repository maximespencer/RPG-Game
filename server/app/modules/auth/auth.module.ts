import { AuthController } from '@app/controllers/auth/auth.controller';
import { AuthService } from '@app/services/auth/auth.service';
import { Module } from '@nestjs/common';

@Module({
    controllers: [AuthController],
    providers: [AuthService],
    exports: [AuthService],
})
export class AuthModule {}
