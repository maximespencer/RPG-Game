import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { from, switchMap } from 'rxjs';
import { environment } from 'src/environments/environment';

const MAP_API_PREFIX = `${environment.serverUrl}/api/maps`;

// Scoped to the map API: Supabase calls carry their own auth and must not receive our header.
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(MAP_API_PREFIX)) return next(request);

  const supabase = inject(SupabaseService);
  return from(supabase.getSession()).pipe(
    switchMap((session) =>
      // eslint-disable-next-line @typescript-eslint/naming-convention -- HTTP header name
      next(session ? request.clone({ setHeaders: { Authorization: `Bearer ${session.access_token}` } }) : request),
    ),
  );
};
