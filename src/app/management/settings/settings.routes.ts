import { Routes } from '@angular/router';
import { PERMISSIONS } from 'src/app/shared/auth/permissions';

export const SETTINGS_ROUTES: Routes = [
  {
    path: 'settings/geography',
    loadComponent: () => import('./geography.component').then(m => m.GeographyComponent),
    data: { breadcrumb: 'Countries & cities', permission: PERMISSIONS.geographyView },
  },
  {
    path: 'settings/currencies',
    loadComponent: () => import('./currencies.component').then(m => m.CurrenciesComponent),
    data: { breadcrumb: 'Currencies', permission: PERMISSIONS.currenciesView },
  },
  {
    path: 'settings/tax-codes',
    loadComponent: () => import('./tax-codes.component').then(m => m.TaxCodesComponent),
    data: { breadcrumb: 'Tax codes', permission: PERMISSIONS.taxCodesView },
  },
  {
    path: 'settings/numbering',
    loadComponent: () => import('./numbering.component').then(m => m.NumberingComponent),
    data: { breadcrumb: 'Document numbering', permission: PERMISSIONS.numberSequencesView },
  },
];
