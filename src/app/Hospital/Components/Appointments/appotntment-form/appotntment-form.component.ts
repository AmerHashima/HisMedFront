// Appointment booking scheduler: pick a doctor, see their real working slots for the week,
// click a free slot to book, or click an existing appointment to confirm / complete / cancel it.
import { Component, computed, effect, EventEmitter, inject, input, OnInit, Output, signal, untracked, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, map, Observable, of, catchError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, DatesSetArg, EventClickArg, EventContentArg, EventInput, DayHeaderContentArg } from '@fullcalendar/core';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import arLocale from '@fullcalendar/core/locales/ar';
import ApiService from 'src/app/shared/services/api.service';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import { SpkNgSelectComponent } from 'src/app/common/spk-ng-select/spk-ng-select.component';
import { BookingPanelComponent, BookingPreset } from '../booking/booking-panel.component';
import {
  ApiResponse, AppointmentVM, DAY_INDEX, DAY_SHORT, DoctorVM, escapeHtml, fmtDateTime, fmtTime, FreeSlot, hhmm, initialsOf, isoDate, isoLocal,
  mapAppointment, mapPatient, minToTime, pad, PatientVM, ScheduleBlock, ScheduleException, STATUS_META, statusMeta, toMin, WEEK_ORDER,
} from '../booking/booking.utils';

@Component({
  selector: 'app-appointment-form',
  standalone: true,
  imports: [FormsModule, FullCalendarModule, BookingPanelComponent, TranslatePipe, SpkNgSelectComponent],
  templateUrl: './appotntment-form.component.html',
  styleUrl: './appotntment-form.component.scss',
})
export class AppotntmentFormComponent implements OnInit {
  private api = inject(ApiService);
  private toastr = inject(ToastrService);
  private router = inject(Router);
  readonly i18n = inject(I18nService);

  oid = input<string>('');
  @Output() cancalEvent = new EventEmitter<void>();
  @ViewChild(FullCalendarComponent) calendar?: FullCalendarComponent;

  readonly statusMeta = STATUS_META;
  readonly weekOrder = WEEK_ORDER;
  readonly dayShort = DAY_SHORT;
  readonly fmtTime = fmtTime;
  readonly fmtDateTime = fmtDateTime;
  readonly initials = initialsOf;
  readonly meta = statusMeta;

  appointmentDate(value: string | Date): string {
    return this.i18n.date(value, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  }

  doctorDisplayName(doctor: DoctorVM | null): string {
    if (!doctor) return '—';
    return this.i18n.pick(doctor.name, doctor.nameAr);
  }

  doctorSpecialty(doctor: DoctorVM | null): string {
    if (!doctor) return '';
    return this.i18n.pick(doctor.specialty, doctor.specialtyAr);
  }

  dayLabel(day: number, weekday: 'long' | 'narrow'): string {
    const date = new Date(2026, 0, 4 + day);
    return this.i18n.date(date, { weekday });
  }

  patientDisplayName(appointment: AppointmentVM): string {
    const patient = this.patients().find(p => p.oid === appointment.patientId);
    return patient ? this.i18n.pick(patient.name, patient.nameAr) : appointment.patientName;
  }

  // ---------- reference data ----------
  loading = signal(true);
  loadError = signal<string | null>(null);
  doctors = signal<DoctorVM[]>([]);
  exceptions = signal<ScheduleException[]>([]);
  patients = signal<PatientVM[]>([]);

  // ---------- filters ----------
  search = signal('');
  /** Selected specialties / branches; empty means "all". */
  specialtyFilter = signal<string[]>([]);
  branchFilter = signal<string[]>([]);
  selectedDoctorId = signal<string | null>(null);
  showCancelled = signal(false);
  rowPx = signal(40);

  // ---------- visible range ----------
  rangeStart = signal<Date | null>(null);
  rangeEnd = signal<Date | null>(null);
  rangeTitle = signal('');
  view = signal<'timeGridWeek' | 'timeGridDay'>('timeGridWeek');
  appointments = signal<AppointmentVM[]>([]);
  apptLoading = signal(false);
  private apptRequest = 0;
  private loadedRange = '';

  // ---------- drawers ----------
  bookingPreset = signal<BookingPreset | null>(null);
  details = signal<AppointmentVM | null>(null);
  saving = signal(false);

  // ---------- derived ----------
  specialties = computed(() => [...new Set(this.doctors().map((d) => d.specialty).filter(Boolean))].sort());
  branches = computed(() => [...new Set(this.doctors().flatMap((d) => [d.branch, ...d.blocks.map((b) => b.branchName)]).filter(Boolean))].sort());

  /** Dropdown options; labels follow the current language. */
  specialtyOptions = computed(() => {
    const ar = new Map(this.doctors().map((d) => [d.specialty, d.specialtyAr] as const));
    return this.specialties().map((s) => ({ value: s, label: this.i18n.pick(s, ar.get(s)) }));
  });
  branchOptions = computed(() => this.branches().map((b) => ({ value: b, label: this.i18n.t(b) })));

  filteredDoctors = computed(() => {
    const q = this.search().trim().toLowerCase();
    const sp = new Set(this.specialtyFilter());
    const br = new Set(this.branchFilter());
    return this.doctors().filter((d) =>
      (!q || [d.name, d.nameAr, d.specialty, d.specialtyAr].some((v) => v?.toLowerCase().includes(q))) &&
      (!sp.size || sp.has(d.specialty)) &&
      (!br.size || br.has(d.branch) || d.blocks.some((b) => br.has(b.branchName))));
  });

  /** Filtered doctors grouped under their specialty, in specialty order. */
  doctorGroups = computed(() => {
    const groups = new Map<string, DoctorVM[]>();
    for (const d of this.filteredDoctors()) {
      const key = d.specialty || '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(d);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
      .map(([key, doctors]) => ({
        key,
        label: key ? this.doctorSpecialty(doctors[0]) : this.i18n.t('Other'),
        doctors,
      }));
  });

  /** Specialty groups the user has collapsed. While searching, every group shows open. */
  collapsedGroups = signal<ReadonlySet<string>>(new Set());

  isGroupOpen(key: string): boolean {
    return !!this.search().trim() || !this.collapsedGroups().has(key);
  }

  toggleGroup(key: string) {
    this.collapsedGroups.update((set) => {
      const next = new Set(set);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  allGroupsCollapsed = computed(() => {
    const groups = this.doctorGroups();
    return groups.length > 0 && groups.every((g) => this.collapsedGroups().has(g.key));
  });

  toggleAllGroups() {
    this.collapsedGroups.set(this.allGroupsCollapsed() ? new Set() : new Set(this.doctorGroups().map((g) => g.key)));
  }

  selectedDoctor = computed(() => this.doctors().find((d) => d.id === this.selectedDoctorId()) ?? null);

  /** Booked (non-cancelled) appointment start keys, per doctor, for quick slot lookups. */
  private bookedKeys = computed(() => {
    const set = new Set<string>();
    for (const a of this.appointments()) if (a.status !== 'Cancelled') set.add(`${a.doctorId}|${a.appointmentDate.slice(0, 16)}`);
    return set;
  });

  /** Per-doctor load for the visible range: free / booked counts shown on the doctor cards. */
  doctorLoad = computed(() => {
    const out: Record<string, { free: number; booked: number }> = {};
    const s = this.rangeStart(), e = this.rangeEnd();
    if (!s || !e) return out;
    for (const d of this.doctors()) {
      const free = this.freeSlots(d, s, e).length;
      const booked = this.appointments().filter((a) => a.doctorId === d.id && a.status !== 'Cancelled').length;
      out[d.id] = { free, booked };
    }
    return out;
  });

  stats = computed(() => {
    const id = this.selectedDoctorId();
    const list = this.appointments().filter((a) => a.doctorId === id);
    const count = (st: string[]) => list.filter((a) => st.includes(a.status)).length;
    return {
      upcoming: count(['Scheduled', 'Confirmed', 'In Progress']),
      completed: count(['Completed']),
      missed: count(['Cancelled', 'No Show']),
      free: id ? this.doctorLoad()[id]?.free ?? 0 : 0,
    };
  });

  calendarOptions: CalendarOptions = {
    plugins: [timeGridPlugin, interactionPlugin],
    initialView: 'timeGridWeek',
    locale: this.i18n.isAr() ? arLocale : 'en',
    headerToolbar: false,
    firstDay: 6,
    allDaySlot: false,
    nowIndicator: true,
    height: 760,
    displayEventEnd: false,
    slotDuration: '00:15:00',
    slotLabelInterval: '01:00',
    slotLabelFormat: { hour: 'numeric', minute: '2-digit', hour12: true },
    eventTimeFormat: { hour: 'numeric', minute: '2-digit', hour12: true },
    slotMinTime: '07:00:00',
    slotMaxTime: '22:00:00',
    eventMinHeight: 22,
    slotEventOverlap: false,
    dayHeaderContent: (arg) => this.renderDayHeader(arg),
    eventContent: (arg) => this.renderEvent(arg),
    eventClick: (arg) => this.onEventClick(arg),
    datesSet: (arg) => this.onDatesSet(arg),
    // Events are pulled on demand; refreshCalendar() asks FullCalendar to pull again when data changes.
    events: (info, success) => success(this.buildEvents(info.start, info.end)),
  };

  constructor() {
    // Push data changes into the live calendar (the Angular wrapper doesn't reliably diff option updates).
    effect(() => {
      const doctor = this.selectedDoctor();
      this.appointments();
      this.exceptions();
      this.showCancelled();
      this.i18n.lang(); // re-render headers, events and the range title when the language changes
      const bounds = this.timeBounds(doctor);
      untracked(() => queueMicrotask(() => this.refreshCalendar(doctor, bounds)));
    });

    // Edit / details deep link: /hospital/appointments?mode=edit&id=...
    effect(() => {
      const id = this.oid();
      if (!id || this.loading()) return;
      this.api.get<ApiResponse<any>>(`Appointment/${id}`).subscribe({
        next: (res) => {
          const a = mapAppointment(res.data);
          this.selectedDoctorId.set(a.doctorId);
          this.details.set(a);
          this.calendar?.getApi().gotoDate(a.appointmentDate.slice(0, 10));
        },
      });
    });
  }

  ngOnInit() {
    this.loadReferenceData();
  }

  // ======================================================================
  // Data loading
  // ======================================================================
  private loadReferenceData() {
    this.loading.set(true);
    forkJoin({
      doctors: this.api.get<ApiResponse<any[]>>('Doctor').pipe(map((r) => r.data ?? [])),
      masters: this.api.get<ApiResponse<any[]>>('DoctorSchedule').pipe(map((r) => r.data ?? []), catchError(() => of([]))),
      exceptions: this.api.get<ApiResponse<any[]>>('DoctorScheduleException').pipe(map((r) => r.data ?? []), catchError(() => of([]))),
      patients: this.api.get<ApiResponse<any[]>>('Patient').pipe(map((r) => r.data ?? []), catchError(() => of([]))),
    }).subscribe({
      next: ({ doctors, masters, exceptions, patients }) => {
        const active = masters.filter((m) => m.isActive !== false);
        const details$: Observable<any>[] = active.map((m) =>
          this.api.get<ApiResponse<any>>(`DoctorSchedule/${m.oid}`).pipe(map((r) => ({ master: m, full: r.data })), catchError(() => of(null))));
        (details$.length ? forkJoin(details$) : of([])).subscribe((full) => {
          const blocksByDoctor: Record<string, ScheduleBlock[]> = {};
          for (const item of full) {
            if (!item?.full) continue;
            const { master, full: f } = item;
            for (const d of f.details ?? []) {
              const dow = DAY_INDEX[(d.dayOfWeekNameEn ?? '').toLowerCase()];
              if (dow === undefined) continue;
              (blocksByDoctor[master.doctorId] ??= []).push({
                dow, start: hhmm(d.startTime) + ':00', end: hhmm(d.endTime) + ':00', dur: Number(d.slotDurationMinutes) || 15,
                from: f.startDate, to: f.endDate, branchId: master.branchId, branchName: master.branchName ?? f.branch,
              });
            }
          }
          const vms: DoctorVM[] = doctors
            .filter((d) => d.isActive !== false)
            .map((d) => {
              const name = [d.firstNameEn, d.lastNameEn].filter(Boolean).join(' ') || d.fullNameEn || d.fullNameAr || d.username || 'Doctor';
              const nameAr = [d.firstNameAr, d.lastNameAr].filter(Boolean).join(' ') || d.fullNameAr || name;
              return {
                id: d.oid, name, nameAr, initials: name.split(' ').map((p: string) => p[0]).slice(0, 2).join('').toUpperCase(),
                gender: d.genderName ?? '', specialty: d.specialtyNameEn ?? '', specialtyAr: d.specialtyNameAr ?? d.specialtyNameEn ?? '', specialtyId: d.specialtyId, branch: d.branchName ?? '',
                branchId: d.branchId, fee: d.consultationFee ?? null, years: d.yearsOfExperience ?? null,
                blocks: (blocksByDoctor[d.oid] ?? []).sort((a, b) => WEEK_ORDER.indexOf(a.dow) - WEEK_ORDER.indexOf(b.dow) || toMin(a.start) - toMin(b.start)),
              };
            })
            .sort((a, b) => Number(b.blocks.length > 0) - Number(a.blocks.length > 0) || a.name.localeCompare(b.name));

          this.doctors.set(vms);
          this.exceptions.set(exceptions.map((e) => ({
            doctorId: e.doctorId, date: e.exceptionDate, start: e.startTime ?? null, end: e.endTime ?? null,
            type: e.exceptionType ?? 'Unavailable', reason: e.reason ?? '',
          })));
          this.patients.set(patients.map(mapPatient).sort((a, b) => a.name.localeCompare(b.name)));

          if (!this.selectedDoctorId()) this.selectedDoctorId.set(this.pickDefaultDoctor(vms));
          this.loading.set(false);
        });
      },
      error: (err) => {
        this.loadError.set(err?.error?.message || 'Could not load doctors and schedules. Is the API running?');
        this.loading.set(false);
      },
    });
  }

  /** Prefer a doctor who works today, so the first screen isn't an empty week. */
  private pickDefaultDoctor(list: DoctorVM[]): string | null {
    const today = new Date().getDay();
    return (list.find((d) => d.blocks.some((b) => b.dow === today)) ?? list.find((d) => d.blocks.length) ?? list[0])?.id ?? null;
  }

  private loadAppointments() {
    const s = this.rangeStart(), e = this.rangeEnd();
    if (!s || !e) return;
    const key = `${s.getTime()}|${e.getTime()}`;
    if (key === this.loadedRange) return; // datesSet can fire twice for one navigation
    this.loadedRange = key;
    const req = ++this.apptRequest;
    this.apptLoading.set(true);
    const end = new Date(e.getTime() - 1000);
    this.api.get<ApiResponse<any[]>>('Appointment', { startDate: isoLocal(s), endDate: isoLocal(end) }).subscribe({
      next: (res) => {
        if (req !== this.apptRequest) return;
        this.appointments.set((res.data ?? []).map(mapAppointment));
        this.apptLoading.set(false);
      },
      error: () => {
        if (req !== this.apptRequest) return;
        this.loadedRange = '';
        this.apptLoading.set(false);
        this.toastr.error(this.i18n.t('Could not load appointments for this period.'));
      },
    });
  }

  // ======================================================================
  // Slots
  // ======================================================================
  private exceptionsFor(doctorId: string, date: string) {
    return this.exceptions().filter((x) => x.doctorId === doctorId && x.date === date);
  }

  /** Free, bookable slots for a doctor between two dates (past slots, booked slots and exceptions removed). */
  freeSlots(d: DoctorVM, from: Date, to: Date): FreeSlot[] {
    const out: FreeSlot[] = [];
    const now = Date.now();
    const booked = this.bookedKeys();
    for (let day = new Date(from); day < to; day.setDate(day.getDate() + 1)) {
      const ds = isoDate(day);
      const blocks = d.blocks.filter((b) => b.dow === day.getDay() && (!b.from || ds >= b.from) && (!b.to || ds <= b.to));
      if (!blocks.length) continue;
      const exc = this.exceptionsFor(d.id, ds);
      for (const b of blocks) {
        for (let m = toMin(b.start); m + b.dur <= toMin(b.end); m += b.dur) {
          const start = new Date(`${ds}T${minToTime(m)}`);
          if (start.getTime() <= now) continue;
          if (booked.has(`${d.id}|${ds}T${minToTime(m).slice(0, 5)}`)) continue;
          if (exc.some((x) => !x.start || (m >= toMin(x.start) && m < toMin(x.end ?? '23:59')))) continue;
          out.push({ doctorId: d.id, start, end: new Date(start.getTime() + b.dur * 60000), branchId: b.branchId, branchName: b.branchName });
        }
      }
    }
    return out;
  }

  private timeBounds(d: DoctorVM | null) {
    if (!d || !d.blocks.length) return { min: '08:00:00', max: '20:00:00', slot: '00:30:00', scroll: '08:00:00', rowPx: 34 };
    const starts = d.blocks.map((b) => toMin(b.start));
    const ends = d.blocks.map((b) => toMin(b.end));
    // Show appointments that fall outside the working window too (legacy / overtime), so nothing is silently hidden.
    const appts = this.appointments().filter((a) => a.doctorId === d.id).map((a) => toMin(a.appointmentDate.slice(11, 16)));
    const min = Math.max(0, Math.floor((Math.min(...starts, ...appts) - 30) / 60) * 60);
    const max = Math.min(24 * 60, Math.ceil((Math.max(...ends, ...appts.map((x) => x + 30)) + 30) / 60) * 60);
    const durs = d.blocks.map((b) => b.dur);
    const slot = Math.min(...durs);
    // Rows are sized so a two-line event (time + patient) fits; short slots get a compact single line.
    const rowPx = slot >= 20 ? 46 : slot >= 15 ? 40 : 30;
    return { min: minToTime(min), max: minToTime(max), slot: `00:${pad(slot)}:00`, scroll: minToTime(Math.max(min, Math.min(...starts) - 30)), rowPx };
  }

  private refreshCalendar(doctor: DoctorVM | null, bounds: { min: string; max: string; slot: string; scroll: string; rowPx: number }) {
    const api = this.calendar?.getApi();
    if (!api) return;
    const locale = this.i18n.isAr() ? arLocale : 'en';
    api.batchRendering(() => {
      if (api.getOption('locale') !== locale) api.setOption('locale', locale);
      if (api.getOption('slotMinTime') !== bounds.min) api.setOption('slotMinTime', bounds.min);
      if (api.getOption('slotMaxTime') !== bounds.max) api.setOption('slotMaxTime', bounds.max);
      if (api.getOption('slotDuration') !== bounds.slot) api.setOption('slotDuration', bounds.slot);
      api.setOption('scrollTime', bounds.scroll);
      api.setOption('businessHours', doctor ? doctor.blocks.map((b) => ({ daysOfWeek: [b.dow], startTime: b.start, endTime: b.end })) : false);
      // a new function reference makes FullCalendar redraw the day headers (free-slot badges)
      api.setOption('dayHeaderContent', (arg: DayHeaderContentArg) => this.renderDayHeader(arg));
    });
    this.rowPx.set(bounds.rowPx);
    this.rangeTitle.set(api.view.title);
    api.refetchEvents();
    if (doctor) api.scrollToTime(bounds.scroll);
  }

  private buildEvents(s: Date, e: Date): EventInput[] {
    const d = this.selectedDoctor();
    if (!d) return [];
    const events: EventInput[] = [];

    for (const a of this.appointments()) {
      if (a.doctorId !== d.id) continue;
      if (a.status === 'Cancelled' && !this.showCancelled()) continue;
      const start = new Date(a.appointmentDate);
      const dur = d.blocks.find((b) => b.dow === start.getDay())?.dur ?? 15;
      events.push({
        id: a.oid, start, end: new Date(start.getTime() + dur * 60000),
        classNames: ['his-ev', `his-ev--${STATUS_META[a.status]?.cls ?? 'scheduled'}`],
        extendedProps: { kind: 'appt', appt: a },
      });
    }
    for (const slot of this.freeSlots(d, s, e)) {
      events.push({ start: slot.start, end: slot.end, classNames: ['his-ev', 'his-ev--free'], extendedProps: { kind: 'free', slot } });
    }
    for (let day = new Date(s); day < e; day.setDate(day.getDate() + 1)) {
      const ds = isoDate(day);
      for (const x of this.exceptionsFor(d.id, ds)) {
        const blocks = d.blocks.filter((b) => b.dow === day.getDay());
        const st = x.start ?? (blocks.length ? blocks[0].start : '00:00:00');
        const en = x.end ?? (blocks.length ? blocks[blocks.length - 1].end : '23:59:00');
        events.push({ start: `${ds}T${st}`, end: `${ds}T${en}`, display: 'background', classNames: ['his-ev-exc'], title: `${this.i18n.t(x.type)}${x.reason ? ' · ' + x.reason : ''}` });
        events.push({ start: `${ds}T${st}`, end: `${ds}T${en}`, classNames: ['his-ev', 'his-ev--exc'], extendedProps: { kind: 'exc', exc: x }, editable: false });
      }
    }
    return events;
  }

  // ======================================================================
  // Calendar rendering
  // ======================================================================
  private renderDayHeader(arg: DayHeaderContentArg) {
    const d = this.selectedDoctor();
    const date = arg.date;
    const ds = isoDate(date);
    const isToday = ds === isoDate(new Date());
    let badge = '';
    if (d) {
      const works = d.blocks.some((b) => b.dow === date.getDay() && (!b.from || ds >= b.from) && (!b.to || ds <= b.to));
      const exc = this.exceptionsFor(d.id, ds);
      const next = new Date(date); next.setDate(next.getDate() + 1);
      const free = works ? this.freeSlots(d, date, next).length : 0;
      const past = next.getTime() <= Date.now();
      if (!works) badge = `<span class="his-dh__badge his-dh__badge--off">${this.i18n.t('Off')}</span>`;
      else if (free) badge = `<span class="his-dh__badge his-dh__badge--free">${free} ${this.i18n.t('free')}</span>`;
      else if (past) badge = `<span class="his-dh__badge his-dh__badge--full">${this.i18n.t('Past')}</span>`;
      else if (exc.length) badge = `<span class="his-dh__badge his-dh__badge--exc">${escapeHtml(this.i18n.t(exc[0].type))}</span>`;
      else badge = `<span class="his-dh__badge his-dh__badge--full">${this.i18n.t('Full')}</span>`;
    }
    return {
      html: `<div class="his-dh${isToday ? ' his-dh--today' : ''}">
        <span class="his-dh__dow">${this.i18n.date(date, { weekday: 'short' })}</span>
        <span class="his-dh__date">${date.getDate()}</span>${badge}</div>`,
    };
  }

  private renderEvent(arg: EventContentArg) {
    const kind = arg.event.extendedProps['kind'];
    if (kind === 'free') {
      return { html: `<div class="his-ev__free"><i class="ri-add-line"></i><span>${escapeHtml(arg.timeText)}</span></div>` };
    }
    if (kind === 'exc') {
      const x = arg.event.extendedProps['exc'] as ScheduleException;
      return { html: `<div class="his-ev__exc"><i class="ri-forbid-2-line"></i><span><b>${escapeHtml(this.i18n.t(x.type))}</b>${x.reason ? ' · ' + escapeHtml(x.reason) : ''}</span></div>` };
    }
    const a = arg.event.extendedProps['appt'] as AppointmentVM | undefined;
    if (!a) return { html: '' }; // background (blocked-time) shading has no content of its own
    const meta = STATUS_META[a.status] ?? STATUS_META['Scheduled'];
    const patientName = this.patientDisplayName(a);
    return {
      html: `<div class="his-ev__body" title="${escapeHtml(patientName)} · ${escapeHtml(this.i18n.t(meta.label))}">
        <i class="${meta.icon} his-ev__icon" aria-hidden="true"></i>
        <span class="his-ev__time">${escapeHtml(arg.timeText)}</span>
        <span class="his-ev__name">${escapeHtml(patientName)}</span>
        <span class="his-ev__status">${escapeHtml(this.i18n.t(meta.label))}</span>
      </div>`,
    };
  }

  private onDatesSet(arg: DatesSetArg) {
    this.rangeStart.set(arg.start);
    this.rangeEnd.set(arg.end);
    this.rangeTitle.set(arg.view.title);
    this.loadAppointments();
  }

  private onEventClick(arg: EventClickArg) {
    const kind = arg.event.extendedProps['kind'];
    if (kind === 'free') this.openBooking(arg.event.extendedProps['slot'] as FreeSlot);
    else if (kind === 'appt') { this.bookingPreset.set(null); this.details.set(arg.event.extendedProps['appt'] as AppointmentVM); }
  }

  // ======================================================================
  // Toolbar
  // ======================================================================
  prev() { this.calendar?.getApi().prev(); }
  next() { this.calendar?.getApi().next(); }
  today() { this.calendar?.getApi().today(); }
  setView(v: 'timeGridWeek' | 'timeGridDay') { this.view.set(v); this.calendar?.getApi().changeView(v); }

  selectDoctor(id: string) {
    this.selectedDoctorId.set(id);
    this.bookingPreset.set(null);
    this.details.set(null);
  }

  /** Jump to the next day this doctor has a free slot. */
  goToNextAvailable() {
    const d = this.selectedDoctor();
    if (!d) return;
    const first = this.firstFreeSlot(d, 60);
    if (first) {
      const api = this.calendar?.getApi();
      api?.gotoDate(first.start);
      api?.scrollToTime(`${pad(Math.max(0, first.start.getHours() - 1))}:00:00`);
      this.openBooking(first);
    }
    else this.toastr.info(this.i18n.t('No free slots in the next 60 days for this doctor.'));
  }

  /** First free slot from today on. Booked slots are only known for the loaded range; the API rejects a clash anyway. */
  private firstFreeSlot(d: DoctorVM, days: number): FreeSlot | null {
    const day = new Date(); day.setHours(0, 0, 0, 0);
    for (let i = 0; i < days; i++, day.setDate(day.getDate() + 1)) {
      const next = new Date(day); next.setDate(next.getDate() + 1);
      const slots = this.freeSlots(d, new Date(day), next);
      if (slots.length) return slots[0];
    }
    return null;
  }

  workDays(d: DoctorVM) { return new Set(d.blocks.map((b) => b.dow)); }

  hoursSummary(d: DoctorVM) {
    const localizedTime = (value: string) => {
      const [hours, minutes] = value.split(':').map(Number);
      const date = new Date(2026, 0, 1, hours, minutes);
      return this.i18n.date(date, { hour: 'numeric', minute: '2-digit' });
    };
    const uniq = [...new Set(d.blocks.map((b) => `${localizedTime(b.start)}–${localizedTime(b.end)}`))];
    return uniq.slice(0, 2).join(', ') + (uniq.length > 2 ? ' …' : '');
  }

  // ======================================================================
  // Booking (the panel does the work; the page just opens it and reflects the result)
  // ======================================================================
  openBooking(slot: FreeSlot) {
    this.details.set(null);
    this.bookingPreset.set({ doctorId: slot.doctorId, start: slot.start });
  }

  /** Page button: start from the patient, doctor defaults to the one on screen. */
  openNewBooking(patientId?: string) {
    this.details.set(null);
    this.bookingPreset.set({ doctorId: this.selectedDoctorId(), start: null, patientId: patientId ?? null });
  }

  onBooked(a: AppointmentVM) {
    const s = this.rangeStart(), e = this.rangeEnd();
    const t = new Date(a.appointmentDate).getTime();
    if (s && e && t >= s.getTime() && t < e.getTime()) this.appointments.update((list) => [...list, a]);
    this.toastr.success(`${this.patientDisplayName(a)} · ${fmtDateTime(a.appointmentDate)}`, this.i18n.t('Appointment booked'));
  }

  onPatientCreated(p: PatientVM) {
    this.patients.update((list) => [p, ...list]);
    this.toastr.success(`${this.i18n.pick(p.name, p.nameAr)} · ${p.mrn}`, this.i18n.t('Patient registered'));
  }

  /** Closing the panel: show the doctor/week of what was just booked so the user sees it on the calendar. */
  onBookingClosed() {
    this.bookingPreset.set(null);
  }

  closeDrawers() { this.bookingPreset.set(null); this.details.set(null); }

  // ======================================================================
  // Status changes for an existing appointment
  // ======================================================================
  isPast(a: AppointmentVM) { return new Date(a.appointmentDate).getTime() < Date.now(); }

  setStatus(a: AppointmentVM, status: string) {
    this.saving.set(true);
    const call$ = status === 'Cancelled'
      ? this.api.post<ApiResponse<any>>(`Appointment/${a.oid}/cancel`, {})
      : this.api.put<ApiResponse<any>>('Appointment', a.oid, {
        oid: a.oid, patientId: a.patientId, doctorId: a.doctorId, appointmentDate: a.appointmentDate,
        appointmentType: a.appointmentType, status, reason: a.reason, branchId: a.branchId,
      });
    call$.subscribe({
      next: () => {
        this.saving.set(false);
        const updated = { ...a, status };
        this.appointments.update((list) => list.map((x) => (x.oid === a.oid ? updated : x)));
        this.details.set(updated);
        this.toastr.success(this.i18n.t('Marked as {status}.', { status: this.i18n.t(statusMeta(status).label).toLowerCase() }), this.patientDisplayName(a));
      },
      error: (err) => {
        this.saving.set(false);
        this.toastr.error(this.i18n.t(err?.error?.message || 'Could not update the appointment.'));
      },
    });
  }

  openPatients() { this.router.navigate(['/patients']); }

  back() {
    this.closeDrawers();
    this.cancalEvent.emit();
  }
}
