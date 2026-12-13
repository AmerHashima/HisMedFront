import { Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NgApexchartsModule } from 'ng-apexcharts';
import { catchError, forkJoin, of } from 'rxjs';
import ApiService from 'src/app/shared/services/api.service';
import { AuthService } from 'src/app/shared/services/auth.service';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';

/* ------------------------------------------------------------------ *
 * HIS dashboard
 *  - LIVE widgets read the HIS API (patients, doctors, appointments).
 *  - SAMPLE widgets (visits trend, ward occupancy, clinical alerts) use
 *    placeholder data until the backend exposes those modules. Each one
 *    is badged "Sample data" in the UI so nobody mistakes it for real.
 * ------------------------------------------------------------------ */

type Tone = 'critical' | 'serious' | 'warning' | 'good';

interface ApptRow {
  id: string;
  date: Date;
  patient: string;
  patientAr: string;
  mrn: string;
  doctor: string;
  doctorAr: string;
  specialty: string;
  specialtyAr: string;
  type: string;
  status: string;
}

interface StatusSlice {
  key: string;
  label: string;
  color: string;
  count: number;
  pct: number;
}

interface Ward {
  name: string;
  occupied: number;
  total: number;
}

// Categorical slots (dataviz reference palette) – fixed order, light / dark steps.
const SLOTS = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'],
};

// AppLookupDetail Oid for GENDER = FEMALE (seeded in HISDbContextSeed).
const FEMALE_LOOKUP_ID = '10000000-0000-0000-0002-000000000002';

// Appointment statuses always keep the same slot (colour follows the entity).
const STATUS_ORDER = [
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'noshow', label: 'No-show' },
];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  imports: [CommonModule, RouterLink, NgApexchartsModule, TranslatePipe],
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly i18n = inject(I18nService);
  private themeObserver?: MutationObserver;

  readonly today = new Date();
  readonly userName = this.auth.getUser()?.fullName || this.auth.getUser()?.username || '';
  readonly greeting = this.buildGreeting();

  isDark = false;
  loading = true;
  apiError = false;

  // ---------- LIVE ----------
  kpi = { patients: 0, doctors: 0, todayAppts: 0, todayDone: 0, todayPending: 0, totalAppts: 0 };
  upcoming: ApptRow[] = [];
  statusSlices: StatusSlice[] = [];
  recentPatients: { name: string; nameAr: string; mrn: string; age: number | null; gender: string; branch: string; created: Date | null }[] = [];
  staff: { initials: string; name: string; nameAr: string; specialty: string; specialtyAr: string; branch: string; years: number | null; tone: number }[] = [];

  // ---------- SAMPLE ----------
  readonly wards: Ward[] = [
    { name: 'Intensive Care (ICU)', occupied: 19, total: 20 },
    { name: 'Emergency', occupied: 22, total: 24 },
    { name: 'Internal Medicine', occupied: 31, total: 40 },
    { name: 'General Surgery', occupied: 25, total: 32 },
    { name: 'Pediatrics', occupied: 14, total: 24 },
    { name: 'Maternity', occupied: 11, total: 20 },
  ];
  readonly occupancyAlert = 85; // % – reference line
  readonly beds = this.wards.reduce(
    (acc, w) => ({ occupied: acc.occupied + w.occupied, total: acc.total + w.total }),
    { occupied: 0, total: 0 },
  );
  readonly bedPct = Math.round((this.beds.occupied / this.beds.total) * 100);

  readonly alerts: { tone: Tone; icon: string; label: string; title: string; meta: string }[] = [
    { tone: 'critical', icon: 'ri-flask-line', label: 'Critical', title: 'Potassium 6.4 mmol/L – Bed ICU-04', meta: 'Lab · 6 min ago' },
    { tone: 'serious', icon: 'ri-hotel-bed-line', label: 'Capacity', title: 'ICU at 95% occupancy', meta: 'Bed management · 20 min ago' },
    { tone: 'warning', icon: 'ri-capsule-line', label: 'Low stock', title: 'Amoxicillin 500mg below reorder level', meta: 'Pharmacy · 1 h ago' },
    { tone: 'good', icon: 'ri-checkbox-circle-line', label: 'Done', title: '12 discharges completed today', meta: 'Inpatient · 2 h ago' },
  ];

  readonly visitDays = computed(() => this.lastNDays(14, this.i18n.locale()));
  readonly visitSeries = [
    { name: 'Outpatient', data: [142, 156, 149, 171, 88, 64, 158, 167, 175, 162, 181, 97, 71, 169] },
    { name: 'Emergency', data: [38, 42, 35, 47, 51, 56, 40, 44, 39, 46, 43, 58, 61, 45] },
  ];
  showVisitsTable = true;
  visitsChart: any = {};

  ngOnInit(): void {
    this.isDark = this.readDark();
    this.buildVisitsChart();
    this.themeObserver = new MutationObserver(() => {
      const dark = this.readDark();
      if (dark !== this.isDark) {
        this.isDark = dark;
        this.buildVisitsChart();
        this.statusSlices = this.statusSlices.map((s, i) => ({ ...s, color: this.slot(i) }));
      }
    });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme-mode'] });
    this.loadLive();
  }

  ngOnDestroy(): void {
    this.themeObserver?.disconnect();
  }

  // ================= LIVE DATA =================
  private loadLive(): void {
    const page = { pageNumber: 1, pageSize: 500 };
    forkJoin({
      patients: this.api.post<any>('Patient/query', page).pipe(catchError(() => of(null))),
      doctors: this.api.post<any>('Doctor/query', page).pipe(catchError(() => of(null))),
      appts: this.api.get<any>('Appointment').pipe(catchError(() => of(null))),
    }).subscribe(({ patients, doctors, appts }) => {
      this.loading = false;
      this.apiError = !patients && !doctors && !appts;

      const patientList: any[] = patients?.data?.data ?? [];
      const doctorList: any[] = doctors?.data?.data ?? [];
      const apptList: any[] = appts?.data ?? [];

      const patientById = new Map(patientList.map((p) => [p.oid, p]));
      const doctorById = new Map(doctorList.map((d) => [d.oid, d]));

      // KPIs
      this.kpi.patients = patients?.data?.totalRecords ?? patientList.length;
      this.kpi.doctors = doctorList.filter((d) => d.isActive !== false).length;
      this.kpi.totalAppts = apptList.length;

      const rows: ApptRow[] = apptList.map((a) => {
        const p = patientById.get(a.patientId);
        const d = doctorById.get(a.doctorId);
        return {
          id: a.oid,
          date: this.parseApiDate(a.appointmentDate),
          patient: a.patientName || p?.fullNameEn || '—',
          patientAr: p?.fullNameAr || '',
          mrn: a.patientMRN || p?.mrn || '',
          doctor: a.doctorName || (d ? `Dr. ${d.firstNameEn ?? ''} ${d.lastNameEn ?? ''}`.trim() : '—'),
          doctorAr: this.doctorNameAr(d),
          specialty: a.specialtyName || d?.specialtyNameEn || '',
          specialtyAr: d?.specialtyNameAr || '',
          type: a.appointmentType || 'Visit',
          status: a.status || 'Scheduled',
        };
      });

      const startOfToday = new Date(this.today.getFullYear(), this.today.getMonth(), this.today.getDate());
      const endOfToday = new Date(startOfToday.getTime() + 86_400_000);
      const todays = rows.filter((r) => r.date >= startOfToday && r.date < endOfToday);
      this.kpi.todayAppts = todays.length;
      this.kpi.todayDone = todays.filter((r) => this.statusKey(r.status) === 'completed').length;
      this.kpi.todayPending = todays.filter((r) => ['scheduled', 'confirmed'].includes(this.statusKey(r.status))).length;

      this.upcoming = rows
        .filter((r) => r.date >= startOfToday)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 7);

      // Status breakdown (all appointments)
      const total = rows.length || 1;
      this.statusSlices = STATUS_ORDER.map((s, i) => {
        const count = rows.filter((r) => this.statusKey(r.status) === s.key).length;
        return { ...s, color: this.slot(i), count, pct: Math.round((count / total) * 100) };
      });

      // Recent registrations
      this.recentPatients = [...patientList]
        .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
        .slice(0, 5)
        .map((p) => ({
          name: p.fullNameEn || `${p.firstNameEn} ${p.lastNameEn}`,
          nameAr: p.fullNameAr || `${p.firstNameAr ?? ''} ${p.lastNameAr ?? ''}`.trim(),
          mrn: p.mrn,
          age: p.age ?? null,
          // genderName is not populated by Patient/query, so fall back to the GENDER lookup id
          gender: p.genderName || (p.genderLookupId === FEMALE_LOOKUP_ID ? 'Female' : p.genderLookupId ? 'Male' : ''),
          branch: p.branchName || '',
          created: p.createdAt ? this.parseApiDate(p.createdAt) : null,
        }));

      // Medical staff
      this.staff = doctorList.slice(0, 6).map((d, i) => {
        const name = `${d.firstNameEn ?? ''} ${d.lastNameEn ?? ''}`.trim();
        return {
          initials: name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase(),
          name: `Dr. ${name}`,
          nameAr: this.doctorNameAr(d),
          specialty: d.specialtyNameEn || '—',
          specialtyAr: d.specialtyNameAr || '',
          branch: d.branchName || '',
          years: d.yearsOfExperience ?? null,
          tone: i % 5,
        };
      });
    });
  }

  // ================= helpers =================
  private doctorNameAr(d: any): string {
    const name = [d?.firstNameAr, d?.lastNameAr].filter(Boolean).join(' ');
    return name && `د. ${name}`;
  }

  statusKey(status: string): string {
    return (status || '').toLowerCase().replace(/[^a-z]/g, '');
  }

  statusClass(status: string): string {
    return 'st-' + this.statusKey(status);
  }

  wardPct(w: Ward): number {
    return Math.round((w.occupied / w.total) * 100);
  }

  wardTone(w: Ward): Tone | null {
    const pct = this.wardPct(w);
    if (pct >= 95) return 'critical';
    if (pct >= this.occupancyAlert) return 'serious';
    return null;
  }

  trackById = (_: number, r: ApptRow) => r.id;

  private slot(i: number): string {
    return (this.isDark ? SLOTS.dark : SLOTS.light)[i];
  }

  /** API returns UTC timestamps without a zone suffix. */
  private parseApiDate(v: string): Date {
    return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : v + 'Z');
  }

  private readDark(): boolean {
    return document.documentElement.getAttribute('data-theme-mode') === 'dark';
  }

  private buildGreeting(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  private lastNDays(n: number, locale: string): string[] {
    const fmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    return Array.from({ length: n }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (n - 1 - i));
      return fmt.format(d);
    });
  }

  private buildVisitsChart(): void {
    const c = this.isDark
      ? { text: 'rgba(255,255,255,0.6)', grid: 'rgba(255,255,255,0.08)', surface: '#19202f' }
      : { text: '#7987a1', grid: '#edf0f5', surface: '#ffffff' };
    const colors = (this.isDark ? SLOTS.dark : SLOTS.light).slice(0, 2);

    this.visitsChart = {
      series: this.visitSeries.map((s) => ({ ...s, name: this.i18n.t(s.name) })),
      chart: {
        type: 'area',
        height: 300,
        toolbar: { show: false },
        zoom: { enabled: false },
        fontFamily: 'inherit',
        foreColor: c.text,
        animations: { enabled: true, speed: 500 },
      },
      colors,
      stroke: { width: 2, curve: 'smooth', lineCap: 'round' },
      fill: { type: 'solid', opacity: 0.1 },
      dataLabels: { enabled: false },
      markers: { size: 0, strokeColors: c.surface, strokeWidth: 2, hover: { size: 5 } },
      grid: {
        borderColor: c.grid,
        strokeDashArray: 0,
        xaxis: { lines: { show: false } },
        padding: { left: 8, right: 8 },
      },
      xaxis: {
        categories: this.visitDays(),
        axisBorder: { show: false },
        axisTicks: { show: false },
        crosshairs: { show: true, stroke: { color: c.text, width: 1, dashArray: 0 } },
        labels: { style: { fontSize: '11px' }, rotate: 0, hideOverlappingLabels: true },
        tooltip: { enabled: false },
      },
      yaxis: { min: 0, tickAmount: 4, labels: { style: { fontSize: '11px' }, formatter: (v: number) => Math.round(v).toString() } },
      legend: {
        position: 'top',
        horizontalAlign: 'left',
        fontSize: '12px',
        markers: { size: 5, shape: 'circle' },
        itemMargin: { horizontal: 10 },
        labels: { colors: c.text },
      },
      tooltip: { shared: true, intersect: false, theme: this.isDark ? 'dark' : 'light', y: { formatter: (v: number) => `${v} visits` } },
    };
  }
}
