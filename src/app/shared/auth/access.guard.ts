import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ToastingMessagesService } from 'src/app/common/service/toasting.service';
import { AuthService } from '../services/auth.service';
import { PermissionService } from './permission.service';

/** Requires a signed-in user and, when the route declares `data: { permission }`, that permission. */
export const accessGuard: CanActivateChildFn = (route, state) => {
  const auth = inject(AuthService);
  const permissions = inject(PermissionService);
  const toast = inject(ToastingMessagesService);
  const router = inject(Router);
  const signIn = () => router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });

  if (!auth.hasToken()) return signIn();

  return permissions.ensureLoaded().pipe(
    map(() => {
      if (permissions.has(route.data['permission'])) return true;
      toast.showToast('You do not have permission to open this page', 'warning');
      return router.createUrlTree(['/dashboard']);
    }),
    // The server could not be reached: open the page and let it show its own error.
    catchError(() => of(auth.hasToken() ? true : signIn()))
  );
};
