import { AuthenticatedRequest } from '@app/interfaces/authenticated-request.interface';
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// The caller's Supabase user id, set by SupabaseAuthGuard.
// eslint-disable-next-line @typescript-eslint/naming-convention -- Nest param decorators are PascalCase
export const UserId = createParamDecorator(
    (_data: unknown, context: ExecutionContext): string => context.switchToHttp().getRequest<AuthenticatedRequest>().userId,
);
