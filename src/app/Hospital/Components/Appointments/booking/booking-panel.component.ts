// "New appointment" panel: patient → doctor & time → visit details, all on one screen.
// Opens empty (from the page button) or pre-filled (from a calendar slot).
import { AfterViewInit, Component, computed, effect, ElementRef, EventEmitter, inject, input, Output, signal, untracked, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { catchError, map, of } from 'rxjs';
import ApiService from 'src/app/shared/services/api.service';
import { TranslatePipe } from 'src/app/shared/i18n/t.pipe';
import { I18nService } from 'src/app/shared/i18n/i18n.service';
import {
  ApiResponse, AppointmentVM, blocksOn, buildDaySlots, DaySlot, DoctorVM, fmtClock, fmtDateTime, fmtShortDate,
  dayShortLabel, initialsOf, isoDate, monthShortLabel, isoLocal, mapAppointment, mapPatient, PatientVM, ScheduleException, statusMeta,
} from './booking.utils';

export interface BookingPreset { doctorId: string | null; start: Date | null; patientId?: string | null; }

interface LookupOption { oid: string; name: string; isDefault?: boolean; }

@Component({
  selector: 'app-booking-panel',
  standalone: true,
  imports: [FormsModule, NgSelectModule, TranslatePipe],
  templateUrl: './booking-panel.component.html',
  styleUrl: './booking-panel.component.scss',
})
export class BookingPanelComponent implements AfterViewInit {
  private api = inject(ApiService);
  readonly i18n = inject(I18nService);

  doctors = input.required<DoctorVM[]>();
  patients = input.required<PatientVM[]>();
  exceptions = input<ScheduleException[]>([]);
  knownAppointments = input<AppointmentVM[]>([]);
  preset = input<BookingPreset>({ doctorId: null, start: null });

  @Output() booked = new EventEmitter<AppointmentVM>();
  @Output() patientCreated = new EventEmitter<PatientVM>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('patientSearch') patientSearch?: ElementRef<HTMLInputElement>;

  readonly visitTypes = ['New', 'Follow-up', 'Consultation', 'Procedure'];
  readonly quickReasons = ['Routine check-up', 'Follow-up on lab results', 'Fever & cough', 'Chest pain', 'Back pain', 'Medication refill'];
  readonly fmtClock = fmtClock;
  readonly fmtDateTime = fmtDateTime;
  readonly fmtShortDate = fmtShortDate;
  readonly initials = initialsOf;
  readonly statusMeta = statusMeta;
  clock = (iso: string) => fmtClock(new Date(iso));
  doctorSearchFn = (term: string, item: { label: string; specialty: string; branch: string }) =>
    `${item.label} ${item.specialty} ${item.branch}`.toLowerCase().includes(term.toLowerCase());

  // ---------- 1. patient ----------
  localPatients = signal<PatientVM[]>([]);
  allPatients = computed(() => [...this.localPatients(), ...this.patients()]);
  patientQuery = signal('');
  activeIndex = signal(0);
  patientId = signal<string | null>(null);
  patient = computed(() => this.allPatients().find((p) => p.oid === this.patientId()) ?? null);
  history = signal<AppointmentVM[]>([]);
  historyLoading = signal(false);

  patientResults = computed(() => {
    const q = this.patientQuery().trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return this.allPatients().filter((p) => words.every((w) => p.search.includes(w))).slice(0, 7);
  });

  // quick registration
  registering = signal(false);
  regSaving = signal(false);
  regError = signal<string | null>(null);
  identityTypes = signal<LookupOption[]>([]);
  genders = signal<LookupOption[]>([]);
  nationalities = signal<LookupOption[]>([]);
  reg = this.emptyReg();

  // ---------- 2. doctor & time ----------
  doctorId = signal<string | null>(null);
  doctor = computed(() => this.doctors().find((d) => d.id === this.doctorId()) ?? null);
  date = signal(isoDate(new Date()));
  slotTime = signal<string | null>(null);
  stripStart = signal(this.startOfDay(new Date()));
  private dayCache = signal<Record<string, AppointmentVM[]>>({});
  dayLoading = signal(false);

  doctorOptions = computed(() => this.doctors().filter((d) => d.blocks.length)
    .map((d) => ({
      id: d.id, label: `${this.i18n.t('Doctor title')} ${this.i18n.pick(d.name, d.nameAr)}`, specialty: this.i18n.pick(d.specialty, d.specialtyAr),
      branch: this.i18n.t(d.branch), fee: d.fee, initials: d.initials, gender: d.gender,
    })));

  daySlots = computed<DaySlot[]>(() => {
    const d = this.doctor();
    if (!d) return [];
    const ds = this.date();
    const cached = this.dayCache()[`${d.id}|${ds}`] ?? [];
    const seen = new Set(cached.map((a) => a.oid));
    const merged = [...cached, ...this.knownAppointments().filter((a) => !seen.has(a.oid))];
    return buildDaySlots(d, ds, merged, this.exceptions());
  });

  slotGroups = computed(() => {
    const groups = [
      { key: 'Morning', icon: 'ri-sun-foggy-line', slots: [] as DaySlot[] },
      { key: 'Afternoon', icon: 'ri-sun-line', slots: [] as DaySlot[] },
      { key: 'Evening', icon: 'ri-moon-clear-line', slots: [] as DaySlot[] },
    ];
    for (const s of this.daySlots()) groups[s.start.getHours() < 12 ? 0 : s.start.getHours() < 17 ? 1 : 2].slots.push(s);
    return groups.filter((g) => g.slots.length);
  });

  freeCount = computed(() => this.daySlots().filter((s) => s.state === 'free').length);
  selectedSlot = computed(() => this.daySlots().find((s) => s.time === this.slotTime() && s.state === 'free') ?? null);

  stripDays = computed(() => {
    this.i18n.lang(); // re-label days/months when the language changes
    const d = this.doctor();
    const today = isoDate(new Date());
    return Array.from({ length: 14 }, (_, i) => {
      const day = new Date(this.stripStart()); day.setDate(day.getDate() + i);
      const ds = isoDate(day);
      const works = !!d && blocksOn(d, ds).length > 0;
      const exc = d ? this.exceptions().filter((x) => x.doctorId === d.id && x.date === ds) : [];
      return {
        ds, dow: dayShortLabel(day), num: day.getDate(), month: monthShortLabel(day),
        works: works && ds >= today, past: ds < today, isToday: ds === today, leave: works && exc.length ? exc[0].type : null,
      };
    });
  });
  stripLabel = computed(() => {
    const days = this.stripDays();
    return days.length ? `${days[0].num} ${days[0].month} – ${days[days.length - 1].num} ${days[days.length - 1].month}` : '';
  });

  // ---------- 3. visit ----------
  type = signal('New');
  private typeTouched = false;
  reason = signal('');
  confirmed = signal(false);

  // ---------- patient context ----------
  lastVisit = computed(() => this.history()
    .filter((a) => a.status === 'Completed' && new Date(a.appointmentDate).getTime() < Date.now())
    .sort((a, b) => b.appointmentDate.localeCompare(a.appointmentDate))[0] ?? null);
  upcoming = computed(() => this.history()
    .filter((a) => !['Cancelled', 'Completed', 'No Show'].includes(a.status) && new Date(a.appointmentDate).getTime() >= Date.now())
    .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate)));
  sameDay = computed(() => this.upcoming().find((a) => a.appointmentDate.startsWith(this.date())) ?? null);
  sameDoctorUpcoming = computed(() => this.upcoming().find((a) => a.doctorId === this.doctorId()) ?? null);
  suggestedType = computed(() => {
    const id = this.doctorId();
    const seen = this.history().some((a) => a.doctorId === id && a.status === 'Completed');
    return seen ? 'Follow-up' : 'New';
  });

  // ---------- submit ----------
  saving = signal(false);
  error = signal<string | null>(null);
  success = signal<AppointmentVM | null>(null);
  canBook = computed(() => !!this.patient() && !!this.selectedSlot() && !this.saving());

  constructor() {
    // Apply the preset once (and whenever the parent opens the panel for a different slot).
    effect(() => {
      const p = this.preset();
      untracked(() => this.applyPreset(p));
    });

    // Load the chosen doctor's appointments for the chosen day (covers days outside the calendar's loaded week).
    effect(() => {
      const d = this.doctorId(), ds = this.date();
      if (!d || !ds) return;
      untracked(() => this.loadDay(d, ds));
    });

    // Patient history: last visit, upcoming bookings, same-day clash.
    effect(() => {
      const id = this.patientId();
      untracked(() => this.loadHistory(id));
    });

    // Follow-up when the patient has seen this doctor before — unless the user already picked a type.
    effect(() => {
      const t = this.suggestedType();
      if (!this.typeTouched) untracked(() => this.type.set(t));
    });
  }

  ngAfterViewInit() {
    if (!this.patientId()) setTimeout(() => this.patientSearch?.nativeElement.focus(), 60);
  }

  private applyPreset(p: BookingPreset) {
    this.success.set(null);
    this.error.set(null);
    if (p.patientId !== undefined) this.patientId.set(p.patientId ?? null);
    const docId = p.doctorId ?? this.doctorId() ?? this.doctors().find((d) => d.blocks.length)?.id ?? null;
    this.doctorId.set(docId);
    if (p.start) {
      this.date.set(isoDate(p.start));
      this.slotTime.set(`${String(p.start.getHours()).padStart(2, '0')}:${String(p.start.getMinutes()).padStart(2, '0')}`);
      this.stripStart.set(this.startOfDay(new Date(Math.max(Date.now(), p.start.getTime() - 2 * 86400000))));
    } else {
      this.slotTime.set(null);
      this.jumpToNextWorkingDay();
    }
  }

  private startOfDay(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

  // ======================================================================
  // Patient
  // ======================================================================
  onPatientKey(ev: KeyboardEvent) {
    const list = this.patientResults();
    if (ev.key === 'ArrowDown') { this.activeIndex.set(Math.min(list.length - 1, this.activeIndex() + 1)); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { this.activeIndex.set(Math.max(0, this.activeIndex() - 1)); ev.preventDefault(); }
    else if (ev.key === 'Enter' && list[this.activeIndex()]) { this.choosePatient(list[this.activeIndex()]); ev.preventDefault(); }
  }

  setQuery(q: string) { this.patientQuery.set(q); this.activeIndex.set(0); }

  choosePatient(p: PatientVM) {
    this.patientId.set(p.oid);
    this.patientQuery.set('');
    this.registering.set(false);
    this.error.set(null);
  }

  clearPatient() {
    this.patientId.set(null);
    this.history.set([]);
    setTimeout(() => this.patientSearch?.nativeElement.focus(), 30);
  }

  private loadHistory(id: string | null) {
    this.history.set([]);
    if (!id) return;
    this.historyLoading.set(true);
    this.api.get<ApiResponse<any[]>>('Appointment', { patientId: id }).subscribe({
      next: (res) => {
        if (this.patientId() !== id) return;
        this.history.set((res.data ?? []).map(mapAppointment));
        this.historyLoading.set(false);
      },
      error: () => this.historyLoading.set(false),
    });
  }

  doctorName(id: string, fallback = '') {
    const d = this.doctors().find((x) => x.id === id);
    const title = this.i18n.t('Doctor title');
    return d ? `${title} ${this.i18n.pick(d.name, d.nameAr)}` : fallback ? `${title} ${fallback}` : this.i18n.t('another doctor');
  }

  patientName(p: PatientVM) {
    return this.i18n.pick(p.name, p.nameAr);
  }

  bookedPatientName(a: AppointmentVM) {
    const p = this.patient();
    return p ? this.patientName(p) : a.patientName;
  }

  // ---------- quick registration ----------
  private emptyReg() {
    const q = this.patientQuery?.() ?? '';
    const digits = /^[0-9+ ]{6,}$/.test(q.trim());
    const [first = '', ...rest] = digits ? [] : q.trim().split(/\s+/);
    return {
      identityTypeId: null as string | null, identityNumber: '', firstNameEn: first, lastNameEn: rest.join(' '),
      firstNameAr: '', lastNameAr: '', genderId: null as string | null, birthDate: '', mobile: digits ? q.trim() : '',
      nationalityId: null as string | null,
    };
  }

  openRegister() {
    this.reg = this.emptyReg();
    this.regError.set(null);
    this.registering.set(true);
    if (!this.identityTypes().length) {
      const load = (code: string) => this.api.get<ApiResponse<any>>(`AppLookup/${code}`, { includeDetails: true }).pipe(
        map((r) => (r.data?.lookupDetails ?? []).map((x: any) => ({ oid: x.oid, name: this.i18n.pick(x.valueNameEn, x.valueNameAr), isDefault: x.isDefault }) as LookupOption)),
        catchError(() => of([] as LookupOption[])));
      load('IDENTITY_TYPE').subscribe((l: LookupOption[]) => { this.identityTypes.set(l); this.reg.identityTypeId ??= (l.find((x) => x.isDefault) ?? l[0])?.oid ?? null; });
      load('GENDER').subscribe((l: LookupOption[]) => this.genders.set(l));
      load('NATIONALITY').subscribe((l: LookupOption[]) => { this.nationalities.set(l); this.reg.nationalityId ??= (l.find((x) => x.isDefault) ?? l[0])?.oid ?? null; });
    } else {
      this.reg.identityTypeId = (this.identityTypes().find((x) => x.isDefault) ?? this.identityTypes()[0])?.oid ?? null;
      this.reg.nationalityId = (this.nationalities().find((x) => x.isDefault) ?? this.nationalities()[0])?.oid ?? null;
    }
  }

  saveRegister() {
    const r = this.reg;
    const missing = [
      !r.firstNameEn.trim() && 'first name (EN)', !r.lastNameEn.trim() && 'last name (EN)',
      !r.firstNameAr.trim() && 'first name (AR)', !r.lastNameAr.trim() && 'last name (AR)',
      !r.identityNumber.trim() && 'ID number', !r.genderId && 'gender', !r.birthDate && 'date of birth', !r.mobile.trim() && 'mobile',
    ].filter(Boolean);
    if (missing.length) {
      this.regError.set(this.i18n.t('Please fill: {fields}.', { fields: missing.map((f) => this.i18n.t(f as string)).join(this.i18n.isAr() ? '، ' : ', ') }));
      return;
    }
    this.regSaving.set(true);
    this.regError.set(null);
    this.api.post<ApiResponse<any>>('Patient', {
      identityTypeLookupId: r.identityTypeId, identityNumber: r.identityNumber.trim(),
      firstNameEn: r.firstNameEn.trim(), lastNameEn: r.lastNameEn.trim(), firstNameAr: r.firstNameAr.trim(), lastNameAr: r.lastNameAr.trim(),
      genderLookupId: r.genderId, birthDate: r.birthDate, mobile: r.mobile.trim(), nationalityLookupId: r.nationalityId,
      branchId: this.selectedSlot()?.branchId ?? this.doctor()?.branchId ?? null,
    }).subscribe({
      next: (res) => {
        this.regSaving.set(false);
        const p = mapPatient(res.data);
        // the create response doesn't carry lookup names / age; fill them from what was entered
        p.gender ||= this.genders().find((g) => g.oid === r.genderId)?.name ?? '';
        if (p.age === null && r.birthDate) p.age = Math.floor((Date.now() - new Date(r.birthDate).getTime()) / 31557600000);
        this.localPatients.update((l) => [p, ...l]);
        this.patientCreated.emit(p);
        this.choosePatient(p);
      },
      error: (err) => {
        this.regSaving.set(false);
        const e = err?.error;
        const list = e?.errors ? (Array.isArray(e.errors) ? e.errors : Object.values(e.errors).flat()) : [];
        this.regError.set(list.length ? list.join(' ') : e?.message || this.i18n.t('Could not register the patient.'));
      },
    });
  }

  // ======================================================================
  // Doctor & time
  // ======================================================================
  setDoctor(id: string | null) {
    this.doctorId.set(id);
    this.slotTime.set(null);
    if (!this.typeTouched) this.type.set(this.suggestedType());
    const d = this.doctor();
    if (d && !blocksOn(d, this.date()).length) this.jumpToNextWorkingDay();
  }

  setDate(ds: string) {
    this.date.set(ds);
    this.slotTime.set(null);
  }

  shiftStrip(days: number) {
    const next = new Date(this.stripStart()); next.setDate(next.getDate() + days);
    const today = this.startOfDay(new Date());
    this.stripStart.set(next < today ? today : next);
  }

  /** Move the date (and strip) to the doctor's next working day from today. */
  private jumpToNextWorkingDay() {
    const d = this.doctor();
    const day = this.startOfDay(new Date());
    if (d) {
      for (let i = 0; i < 60; i++) {
        if (blocksOn(d, isoDate(day)).length) break;
        day.setDate(day.getDate() + 1);
      }
    }
    this.date.set(isoDate(day));
    const strip = this.startOfDay(new Date());
    if (day.getTime() - strip.getTime() > 10 * 86400000) strip.setTime(day.getTime() - 86400000);
    this.stripStart.set(strip);
  }

  private loadDay(doctorId: string, ds: string) {
    const key = `${doctorId}|${ds}`;
    if (this.dayCache()[key]) return;
    this.dayLoading.set(true);
    this.api.get<ApiResponse<any[]>>('Appointment', { doctorId, date: ds }).subscribe({
      next: (res) => {
        this.dayCache.update((c) => ({ ...c, [key]: (res.data ?? []).map(mapAppointment) }));
        this.dayLoading.set(false);
      },
      error: () => this.dayLoading.set(false),
    });
  }

  pickSlot(s: DaySlot) { if (s.state === 'free') { this.slotTime.set(s.time); this.error.set(null); } }

  setType(t: string) { this.type.set(t); this.typeTouched = true; }

  // ======================================================================
  // Submit
  // ======================================================================
  book() {
    const slot = this.selectedSlot();
    const p = this.patient();
    if (!p) { this.error.set(this.i18n.t('Choose or register the patient first.')); return; }
    if (!slot) { this.error.set(this.i18n.t('Pick a free time.')); return; }
    this.saving.set(true);
    this.error.set(null);
    this.api.post<ApiResponse<any>>('Appointment', {
      patientId: p.oid, doctorId: slot.doctorId, appointmentDate: isoLocal(slot.start),
      appointmentType: this.type(), status: this.confirmed() ? 'Confirmed' : 'Scheduled',
      reason: this.reason().trim() || null, branchId: slot.branchId,
    }).subscribe({
      next: (res) => {
        this.saving.set(false);
        const d = this.doctor();
        const appt = mapAppointment({ ...res.data, patientName: res.data?.patientName ?? p.name, patientMRN: res.data?.patientMRN ?? p.mrn,
          doctorName: res.data?.doctorName || d?.name, specialtyName: res.data?.specialtyName || d?.specialty });
        const key = `${slot.doctorId}|${this.date()}`;
        this.dayCache.update((c) => ({ ...c, [key]: [...(c[key] ?? []), appt] }));
        this.history.update((h) => [...h, appt]);
        this.success.set(appt);
        this.booked.emit(appt);
      },
      error: (err) => {
        this.saving.set(false);
        const e = err?.error;
        this.error.set(e?.message || (Array.isArray(e?.errors) ? e.errors.join(', ') : '') || this.i18n.t('Could not book this time. Please try again.'));
        // someone may have taken the slot: refresh that day
        const d = this.doctorId();
        if (d) { this.dayCache.update((c) => { const n = { ...c }; delete n[`${d}|${this.date()}`]; return n; }); this.loadDay(d, this.date()); }
      },
    });
  }

  /** After a booking: same patient, same doctor, choose another time. */
  bookAnother() {
    this.success.set(null);
    this.slotTime.set(null);
    this.reason.set('');
    this.confirmed.set(false);
    this.typeTouched = false;
    this.type.set(this.suggestedType());
  }

  newBooking() {
    this.bookAnother();
    this.clearPatient();
  }

  close() { this.closed.emit(); }
}
