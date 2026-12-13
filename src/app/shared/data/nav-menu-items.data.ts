// src\app\shared\data\nav-menu-items.data.ts
import { PERMISSIONS } from '../auth/permissions';
import type { Menu } from '../models/menu.model';

// Sidebar icons use the Remix Icon font (already bundled via icons.css).
const icon = (name: string) => `<i class="${name} side-menu__icon his-menu-icon" aria-hidden="true"></i>`;

export const NAV_MENU_ITEMS: Menu[] = [
  // ───────────── Overview ─────────────
  { headTitle: 'Overview' },
  {
    path: '/dashboard',
    title: 'Dashboard',
    icon: icon('ri-dashboard-3-line'),
    type: 'link',
    dirchange: false,
    active: true,
  },

  // ───────────── Patient care ─────────────
  { headTitle: 'Patient care' },
  {
    title: 'Patients',
    path: '/patients',
    icon: icon('ri-user-heart-line'),
    type: 'sub',
    dirchange: false,
    active: false,
    children: [
      { title: 'Patient registry', path: '/patients', permission: PERMISSIONS.patientsView, type: 'link', dirchange: false, active: false },
      { title: 'Register patient', path: '/patients/create', permission: PERMISSIONS.patientsCreate, type: 'link', dirchange: false, active: false },
    ],
  },
  {
    title: 'Appointments',
    path: '/hospital/appointments',
    permission: PERMISSIONS.appointmentsView,
    icon: icon('ri-calendar-check-line'),
    type: 'link',
    dirchange: false,
    active: false,
  },

  // ───────────── Medical staff ─────────────
  { headTitle: 'Medical staff' },
  {
    title: 'Doctors',
    path: '/doctors',
    icon: icon('ri-stethoscope-line'),
    type: 'sub',
    dirchange: false,
    active: false,
    children: [
      { title: 'Doctors directory', path: '/doctors', permission: PERMISSIONS.doctorsView, type: 'link', dirchange: false, active: false },
      { title: 'Schedules', path: '/doctors/schedules', permission: PERMISSIONS.schedulesView, type: 'link', dirchange: false, active: false },
      { title: 'Schedule exceptions', path: '/doctors/exceptions', permission: PERMISSIONS.schedulesView, type: 'link', dirchange: false, active: false },
    ],
  },

  // ───────────── Hospital setup ─────────────
  { headTitle: 'Hospital setup' },
  {
    title: 'Facilities & branches',
    path: '/hospital/branches',
    icon: icon('ri-hospital-line'),
    type: 'sub',
    dirchange: false,
    active: false,
    children: [
      { title: 'Facilities', path: '/hospital/facilities', permission: PERMISSIONS.facilitiesView, type: 'link', dirchange: false, active: false },
      { title: 'Branches', path: '/hospital/branches', permission: PERMISSIONS.branchesView, type: 'link', dirchange: false, active: false },
      { title: 'Departments', path: '/hospital/departments', permission: PERMISSIONS.departmentsView, type: 'link', dirchange: false, active: false },
      { title: 'Specialities', path: '/hospital/specialities', permission: PERMISSIONS.specialtiesView, type: 'link', dirchange: false, active: false },
    ],
  },
  {
    title: 'Administration',
    path: '/users',
    icon: icon('ri-shield-user-line'),
    type: 'sub',
    dirchange: false,
    active: false,
    children: [
      { title: 'Users', path: '/users', permission: PERMISSIONS.usersView, type: 'link', dirchange: false, active: false },
      { title: 'Roles & permissions', path: '/roles', permission: PERMISSIONS.rolesView, type: 'link', dirchange: false, active: false },
      { title: 'Lookups', path: '/looks-up', permission: PERMISSIONS.lookupsView, type: 'link', dirchange: false, active: false },
      { title: 'Countries & cities', path: '/settings/geography', permission: PERMISSIONS.geographyView, type: 'link', dirchange: false, active: false },
      { title: 'Currencies', path: '/settings/currencies', permission: PERMISSIONS.currenciesView, type: 'link', dirchange: false, active: false },
      { title: 'Tax codes', path: '/settings/tax-codes', permission: PERMISSIONS.taxCodesView, type: 'link', dirchange: false, active: false },
      { title: 'Document numbering', path: '/settings/numbering', permission: PERMISSIONS.numberSequencesView, type: 'link', dirchange: false, active: false },
    ],
  },
];
