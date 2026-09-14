import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';

export const sessionGuard: CanActivateFn = async () => {
  const authState = inject(AuthStateService);
  const router = inject(Router);

  await authState.initialize();

  if (authState.isAuthenticated()) {
    return true;
  }

  router.navigate(['/welcome']);
  return false;
};
