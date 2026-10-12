import { AuthService } from '@app/services/auth/auth.service';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';

export interface AuthenticatedRequest extends Request {
    userId: string;
}

// HTTP counterpart of the socket identify step: ownership rules need to know who is calling.
@Injectable()
export class SupabaseAuthGuard implements CanActivate {
    constructor(private readonly authService: AuthService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const authorization = request.headers.authorization;
        const accessToken = authorization?.startsWith('Bearer ') ? authorization.slice('Bearer '.length) : null;

        // verifyAccessToken throws UnauthorizedException for a missing or invalid token.
        request.userId = await this.authService.verifyAccessToken(accessToken);
        return true;
    }
}
