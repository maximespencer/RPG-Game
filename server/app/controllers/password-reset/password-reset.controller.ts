import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNoContentResponse, ApiOkResponse, ApiTooManyRequestsResponse } from '@nestjs/swagger';

import { RequestResetCodeDto, ResetPasswordDto, VerifyResetCodeDto } from '@app/model/dto/password-reset/password-reset.dto';
import { PasswordResetService } from '@app/services/password-reset/password-reset.service';

// Public: the user who forgot their password has no session.
@Controller('auth/password-reset')
export class PasswordResetController {
    constructor(private readonly passwordResetService: PasswordResetService) {}

    @ApiNoContentResponse({ description: 'Code envoyé, ou aucun compte pour ce courriel (indiscernables)' })
    @ApiTooManyRequestsResponse({ description: 'RESEND_TOO_SOON, avec retryAfterSeconds' })
    @Post('request')
    @HttpCode(HttpStatus.NO_CONTENT)
    async requestCode(@Body() body: RequestResetCodeDto): Promise<void> {
        await this.passwordResetService.requestCode(body.email);
    }

    @ApiOkResponse({ description: 'Code valide : jeton autorisant la réinitialisation' })
    @ApiBadRequestResponse({ description: 'INVALID_CODE, EXPIRED_CODE ou TOO_MANY_ATTEMPTS' })
    @Post('verify')
    @HttpCode(HttpStatus.OK)
    async verifyCode(@Body() body: VerifyResetCodeDto): Promise<{ resetToken: string }> {
        return { resetToken: await this.passwordResetService.verifyCode(body.email, body.code) };
    }

    @ApiNoContentResponse({ description: 'Mot de passe réinitialisé' })
    @ApiBadRequestResponse({ description: 'INVALID_RESET_TOKEN ou WEAK_PASSWORD' })
    @Post('confirm')
    @HttpCode(HttpStatus.NO_CONTENT)
    async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
        await this.passwordResetService.resetPassword(body.resetToken, body.password);
    }
}
