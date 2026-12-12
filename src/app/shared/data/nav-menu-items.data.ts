// src\app\shared\data\nav-menu-items.data.ts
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
      { title: 'Patient registry', path: '/patients', type: 'link', dirchange: false, active: false },
      { title: 'Register patient', path: '/patients/create', type: 'link', dirchange: false, active: false },
    ],
  },
  {
    title: 'Appointments',
    path: '/hospital/appointments',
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
      { title: 'Doctors directory', path: '/doctors', type: 'link', dirchange: false, active: false },
      { title: 'Schedules', path: '/doctors/schedules', type: 'link', dirchange: false, active: false },
      { title: 'Schedule exceptions', path: '/doctors/exceptions', type: 'link', dirchange: false, active: false },
    ],
  },

  // ───────────── Hospital setup ─────────────
  { headTitle: 'Hospital setup' },
  {
    title: 'Facilities',
    path: '/hospital/branches',
    icon: icon('ri-hospital-line'),
    type: 'sub',
    dirchange: false,
    active: false,
    children: [
      { title: 'Branches', path: '/hospital/branches', type: 'link', dirchange: false, active: false },
      { title: 'Specialities', path: '/hospital/specialities', type: 'link', dirchange: false, active: false },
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
      { title: 'Users & roles', path: '/users', type: 'link', dirchange: false, active: false },
      { title: 'Lookups', path: '/looks-up', type: 'link', dirchange: false, active: false },
    ],
  },
];
