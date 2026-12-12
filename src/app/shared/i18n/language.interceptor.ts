import { HttpInterceptorFn } from '@angular/common/http';

const STORAGE_KEY = 'his_lang';

export const languageInterceptor: HttpInterceptorFn = (request, next) => {
  const language = localStorage.getItem(STORAGE_KEY) === 'ar' ? 'ar' : 'en';
  return next(request.clone({
    setHeaders: { 'Accept-Language': language }
  }));
};
