// src\app\app.routes.ts
import { Routes } from '@angular/router';
import { Content_Routes } from './shared/routes/content.routes';
import { Full_Content_Routes } from './shared/routes/full.routes';
import { accessGuard } from './shared/auth/access.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    title: 'HisMed - Sign In',
    loadComponent: () => import('./authentication/authentication.component').then(m => m.AuthenticationComponent),
  },
  { path: '', canActivateChild: [accessGuard], loadComponent: () => import('./shared/layouts/full-layout/full-layout.component').then(m => m.FullLayoutComponent), children: Full_Content_Routes },
  { path: '', loadComponent: () => import('./shared/layouts/content-layout/content-layout.component').then(m => m.ContentLayoutComponent), children: Content_Routes },
  { path: '**', redirectTo: '/custompages/error404' },
];



