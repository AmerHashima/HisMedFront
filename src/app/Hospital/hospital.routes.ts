import { Routes } from '@angular/router';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

export const HOSPITAL_ROUTES: Routes = [
  {
    path: 'hospital',
    loadComponent: () =>
      import('./Components/hospital-layout/hospital-layout.component')
        .then(m => m.HospitalLayoutComponent),
    data: { breadcrumb: 'Hospital' },
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./Components/hospital/hospital.component')
            .then(m => m.HospitalComponent),
      },
      {
        path: 'facilities',
        loadComponent: () =>
          import('./Components/facilities/facilities.component').then(m => m.FacilitiesComponent),
        data: { breadcrumb: 'Facilities', permission: PERMISSIONS.facilitiesView },
      },
      {
        path: 'departments',
        loadComponent: () =>
          import('./Components/departments/departments.component').then(m => m.DepartmentsComponent),
        data: { breadcrumb: 'Departments', permission: PERMISSIONS.departmentsView },
      },
      {
        path: 'branches',
        data: { permission: PERMISSIONS.branchesView },
        loadChildren: () => import('./branches.routes').then(m => m.default),
      },
      {
        path: 'specialities',
        data: { permission: PERMISSIONS.specialtiesView },
        loadChildren: () =>
          import('./specialities.routes').then(m => m.default),
      },
      {
        path: 'appointments',
        data: { permission: PERMISSIONS.appointmentsView },
        loadChildren: () =>
          import('./appointments.routes').then(m => m.default),
      },
    ],
  },
];
