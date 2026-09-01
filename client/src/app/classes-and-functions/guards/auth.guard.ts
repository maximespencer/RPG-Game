import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';

export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const cameFromInitial = sessionStorage.getItem(SessionStorageKeys.FromInitialPage);

  if (cameFromInitial === 'true') {
    return true;
  }

  router.navigate(['/']);
  return false;
};