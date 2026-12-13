// src\app\management\user\user.routes.ts
import { Routes } from '@angular/router';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

export const USERS_ROUTES: Routes = [
  {
    path: 'users',
    loadComponent: () =>
      import('./components/users-layout/users-layout.component')
        .then(m => m.UsersLayoutComponent),
    data: { breadcrumb: 'Users', permission: PERMISSIONS.usersView },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./components/users/users.component')
            .then(m => m.UsersComponent),
      },
      {
        path: 'create',
        loadComponent: () =>
          import('./components/create-user/create-user.component')
            .then(m => m.CreateUserComponent),
        data: { breadcrumb: 'Add User' }

      },
      {
        path: 'edit/:id',
        loadComponent: () =>
          import('./components/edit-user/edit-user.component')
            .then(m => m.EditUserComponent),
        data: { breadcrumb: 'Edit User' }

      },
      {
        path: 'user/:id',
        loadComponent: () =>
          import('./components/user/user.component')
            .then(m => m.UserComponent),
        data: { breadcrumb: 'User' }

      },

    ],
  },
];
