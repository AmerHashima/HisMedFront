import { Routes } from '@angular/router';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

export const ROLES_ROUTES: Routes = [
  {
    path: 'roles',
    loadComponent: () => import('./roles.component').then(m => m.RolesComponent),
    data: { breadcrumb: 'Roles & permissions', permission: PERMISSIONS.rolesView },
  },
];
