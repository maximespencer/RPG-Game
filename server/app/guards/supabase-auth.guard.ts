import { AuthenticatedRequest } from '@app/interfaces/authenticated-request.interface';
import { AuthService } from '@app/services/auth/auth.service';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';


const BEARER_PREFIX = 'Bearer ';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
    constructor(private readonly authService: AuthService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
        const authorization = request.headers.authorization;

        // verifyAccessToken throws UnauthorizedException for a missing or invalid token.
        const accessToken = authorization?.startsWith(BEARER_PREFIX) ? authorization.slice(BEARER_PREFIX.length).trim() : null;

        request.userId = await this.authService.verifyAccessToken(accessToken);
        return true;
    }
}
