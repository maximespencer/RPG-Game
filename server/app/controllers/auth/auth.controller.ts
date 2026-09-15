import { Controller, Delete, Headers, HttpStatus, Res, UnauthorizedException } from '@nestjs/common';
import { ApiNoContentResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Response } from 'express';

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
}
