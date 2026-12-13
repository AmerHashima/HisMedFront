import { Routes } from '@angular/router';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';
import { CreateNewLookupmasterComponent } from './components/create-new-lookupmaster/create-new-lookupmaster.component';
import { CreateLookUpMasterDetailsComponent } from './components/create-look-up-master-details/create-look-up-master-details.component';

const LOOKUP_ROUTES: Routes = [
  {
    path: 'looks-up',
    loadComponent: () =>
      import('./components/lookup-layout/lookup-layout.component')
        .then(m => m.LookupLayoutComponent),
    data: { breadcrumb: 'LookUps', permission: PERMISSIONS.lookupsView },
    children:[
      {
        path: '',
        loadComponent: () =>
          import('./components/all-looksups/all-looksups.component')
            .then(m => m.AllLooksupsComponent),
        data: { breadcrumb: 'All Lookups' },
      },
      {
        path: 'create',
        loadComponent: () =>
          import('./components/create-new-lookupmaster/create-new-lookupmaster.component')
            .then(m => m.CreateNewLookupmasterComponent),
        data: { breadcrumb: 'Add LookUP' },
      },
      {
        path: 'createDetails',
        loadComponent: () =>
          import('./components/create-look-up-master-details/create-look-up-master-details.component')
            .then(m => m.CreateLookUpMasterDetailsComponent),
        data: { breadcrumb: 'Add Lookup Details' },
      },

    ]
  }
];

export default LOOKUP_ROUTES;
