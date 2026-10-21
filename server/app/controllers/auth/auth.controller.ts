import { Body, Controller, Delete, Headers, HttpStatus, Patch, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Response } from 'express';

import { UserId } from '@app/decorators/user-id.decorator';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { UpdateEmailDto } from '@app/model/dto/auth/update-email.dto';
import { AuthService } from '@app/services/auth/auth.service';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) {}

    @ApiNoContentResponse({ description: 'Compte supprimé avec succès (3.3.1.12)' })
    @ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
    @Delete('/delete-account')
    async deleteAccount(@Headers('authorization') authorization: string, @Res() res: Response) {
        const accessToken = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : null;

        if (!accessToken) {
            throw new UnauthorizedException('Jeton de session manquant');
        }

        await this.authService.deleteAccount(accessToken);
        return res.sendStatus(HttpStatus.NO_CONTENT);
    }

    @ApiBearerAuth()
    @ApiNoContentResponse({ description: 'Courriel mis à jour' })
    @ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
    @UseGuards(SupabaseAuthGuard)
    @Patch('email')
    async updateEmail(@UserId() userId: string, @Body() body: UpdateEmailDto, @Res() res: Response) {
        await this.authService.updateEmail(userId, body.email);
        return res.sendStatus(HttpStatus.NO_CONTENT);
    }
}
