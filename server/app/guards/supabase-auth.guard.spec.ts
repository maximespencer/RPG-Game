import { AuthService } from '@app/services/auth/auth.service';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { createStubInstance, SinonStubbedInstance } from 'sinon';
import { SupabaseAuthGuard } from './supabase-auth.guard';

const contextFor = (request: object): ExecutionContext =>
    ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

describe('SupabaseAuthGuard', () => {
    let authService: SinonStubbedInstance<AuthService>;
    let guard: SupabaseAuthGuard;

    beforeEach(() => {
        authService = createStubInstance(AuthService);
        guard = new SupabaseAuthGuard(authService);
    });

    it('attaches the verified user id to the request', async () => {
        authService.verifyAccessToken.resolves('user-1');
        const request: { headers: object; userId?: string } = { headers: { authorization: 'Bearer token-1' } };

        await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
        expect(authService.verifyAccessToken.calledWith('token-1')).toBe(true);
        expect(request.userId).toBe('user-1');
    });

    it('rejects a missing or non-Bearer header with 401', async () => {
        authService.verifyAccessToken.rejects(new UnauthorizedException());
        await expect(guard.canActivate(contextFor({ headers: { authorization: 'Basic abc' } }))).rejects.toBeInstanceOf(UnauthorizedException);
        expect(authService.verifyAccessToken.calledWith(null)).toBe(true);
    });
});
