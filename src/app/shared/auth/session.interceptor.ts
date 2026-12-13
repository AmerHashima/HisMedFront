import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { ToastingMessagesService } from 'src/app/common/service/toasting.service';
import { environment } from 'src/environments/environment';
import { AuthService } from '../services/auth.service';

const WITHOUT_SESSION = /\/Auth\/(login|register|refresh)$/i;
const READS = /\/query$/i;

/** Renews an expired access token once and repeats the request; ends the session when that is not possible. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.baseUrl) || WITHOUT_SESSION.test(request.url)) return next(request);

  const auth = inject(AuthService);
  const toast = inject(ToastingMessagesService);

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 403 && request.method !== 'GET' && !READS.test(request.url)) {
        toast.showToast(error.error?.message ?? 'You do not have permission to do this', 'error');
      }
      if (error.status !== 401) return throwError(() => error);

      const rejected = request.headers.get('Authorization')?.replace(/^bearer\s+/i, '') ?? null;
      return auth.renewToken(rejected).pipe(
        switchMap((token) => {
          if (token) return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
          auth.endSession();
          return throwError(() => error);
        })
      );
    })
  );
};
