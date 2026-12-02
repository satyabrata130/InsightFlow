import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.waitForInit();
  if (!auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/workspace/overview']);
};
