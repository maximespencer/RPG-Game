import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { from, switchMap } from 'rxjs';
import { environment } from 'src/environments/environment';

const APPLICATION_API_PREFIX = `${environment.serverUrl}/api/`;

// Scoped to this application's exact API origin/prefix: Supabase and third-party calls carry
// their own authentication and must never receive the account's Bearer token.
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(APPLICATION_API_PREFIX)) return next(request);

  const supabase = inject(SupabaseService);
  return from(supabase.getSession()).pipe(
    switchMap((session) =>
      // eslint-disable-next-line @typescript-eslint/naming-convention -- HTTP header name
      next(session ? request.clone({ setHeaders: { Authorization: `Bearer ${session.access_token}` } }) : request),
    ),
  );
};
