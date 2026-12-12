// Shared types and pure helpers for the appointment scheduler and the booking panel.
import { formatLocale } from 'src/app/shared/i18n/i18n.service';

export interface ApiResponse<T> { success: boolean; message?: string; data: T; }

export interface ScheduleBlock { dow: number; start: string; end: string; dur: number; from: string; to: string; branchId: string; branchName: string; }
export interface ScheduleException { doctorId: string; date: string; start: string | null; end: string | null; type: string; reason: string; }

export interface DoctorVM {
  id: string; name: string; nameAr?: string; initials: string; gender: string;
  specialty: string; specialtyAr?: string; specialtyId: string; branch: string; branchId: string; fee: number | null; years: number | null;
  blocks: ScheduleBlock[];
}

export interface AppointmentVM {
  oid: string; patientId: string; patientName: string; patientMRN: string;
  doctorId: string; doctorName: string; specialtyName: string;
  appointmentDate: string; appointmentType: string; status: string; reason: string;
  branchId: string | null; branchName: string | null;
}

export interface PatientVM {
  oid: string; name: string; nameAr: string; mrn: string; mobile: string; identity: string;
  age: number | null; gender: string; search: string;
}

export interface FreeSlot { doctorId: string; start: Date; end: Date; branchId: string; branchName: string; }

export type SlotState = 'free' | 'booked' | 'past' | 'blocked';
export interface DaySlot extends FreeSlot { time: string; state: SlotState; }

export const STATUS_META: Record<string, { cls: string; icon: string; label: string }> = {
  Scheduled: { cls: 'scheduled', icon: 'ri-calendar-event-line', label: 'Scheduled' },
  Confirmed: { cls: 'confirmed', icon: 'ri-checkbox-circle-line', label: 'Confirmed' },
  'In Progress': { cls: 'progress', icon: 'ri-loader-4-line', label: 'In progress' },
  Completed: { cls: 'completed', icon: 'ri-check-double-line', label: 'Completed' },
  'No Show': { cls: 'noshow', icon: 'ri-user-unfollow-line', label: 'No show' },
  Cancelled: { cls: 'cancelled', icon: 'ri-close-circle-line', label: 'Cancelled' },
};
export const statusMeta = (status: string) =>
  STATUS_META[status] ?? { cls: 'scheduled', icon: 'ri-calendar-event-line', label: status || 'Scheduled' };

// JS getDay(): 0 = Sunday … 6 = Saturday. The clinic week starts on Saturday.
export const DAY_INDEX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isoLocal = (d: Date) => `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
export const hhmm = (t: string) => (t ?? '').slice(0, 5);
export const toMin = (t: string) => { const [h, m] = hhmm(t).split(':').map(Number); return h * 60 + m; };
export const minToTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`;
export const escapeHtml = (s: string) =>
  (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const initialsOf = (name: string) =>
  (name ?? '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

/** True while the UI is in English: English keeps the compact '4:00 PM' / 'Fri 11 Dec' formats. */
const isEn = () => formatLocale().startsWith('en');

export function fmtTime(t: string) {
  const [h, m] = hhmm(t).split(':').map(Number);
  if (isEn()) return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(formatLocale(), { hour: 'numeric', minute: '2-digit', hour12: true });
}
export const fmtClock = (d: Date) => fmtTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
export function fmtDateTime(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleString(formatLocale(), { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + fmtClock(d);
}
export function fmtShortDate(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${dayShortLabel(d)} ${d.getDate()} ${monthShortLabel(d)}`;
}
/** Short weekday name in the current UI language ('Fri' / 'الجمعة'). */
export const dayShortLabel = (d: Date) => (isEn() ? DAY_SHORT[d.getDay()] : d.toLocaleDateString(formatLocale(), { weekday: 'short' }));
/** Short month name in the current UI language ('Dec' / 'ديسمبر'). */
export const monthShortLabel = (d: Date) => (isEn() ? MONTH_SHORT[d.getMonth()] : d.toLocaleDateString(formatLocale(), { month: 'short' }));

/** Schedule blocks that apply to a doctor on a given date (weekday + validity window). */
export function blocksOn(d: DoctorVM, ds: string) {
  const dow = new Date(`${ds}T00:00:00`).getDay();
  return d.blocks.filter((b) => b.dow === dow && (!b.from || ds >= b.from) && (!b.to || ds <= b.to));
}

/** Every slot of a doctor's day with its state. `appts` may contain other doctors/days; they are filtered here. */
export function buildDaySlots(d: DoctorVM, ds: string, appts: AppointmentVM[], exceptions: ScheduleException[], now = Date.now()): DaySlot[] {
  const blocks = blocksOn(d, ds);
  if (!blocks.length) return [];
  const booked = new Set(appts.filter((a) => a.doctorId === d.id && a.status !== 'Cancelled' && a.appointmentDate.startsWith(ds))
    .map((a) => a.appointmentDate.slice(11, 16)));
  const exc = exceptions.filter((x) => x.doctorId === d.id && x.date === ds);
  const out: DaySlot[] = [];
  for (const b of blocks) {
    for (let m = toMin(b.start); m + b.dur <= toMin(b.end); m += b.dur) {
      const time = minToTime(m).slice(0, 5);
      const start = new Date(`${ds}T${time}:00`);
      const blocked = exc.some((x) => !x.start || (m >= toMin(x.start) && m < toMin(x.end ?? '23:59')));
      const state: SlotState = blocked ? 'blocked' : booked.has(time) ? 'booked' : start.getTime() <= now ? 'past' : 'free';
      out.push({ doctorId: d.id, start, end: new Date(start.getTime() + b.dur * 60000), branchId: b.branchId, branchName: b.branchName, time, state });
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function mapAppointment(a: any): AppointmentVM {
  return {
    oid: a.oid, patientId: a.patientId, patientName: a.patientName ?? 'Patient', patientMRN: a.patientMRN ?? '',
    doctorId: a.doctorId, doctorName: a.doctorName ?? '', specialtyName: a.specialtyName ?? '',
    appointmentDate: (a.appointmentDate ?? '').slice(0, 19), appointmentType: a.appointmentType ?? '',
    status: a.status ?? 'Scheduled', reason: a.reason ?? '', branchId: a.branchId ?? null, branchName: a.branchName ?? null,
  };
}

export function mapPatient(p: any): PatientVM {
  const name = p.fullNameEn || [p.firstNameEn, p.middleNameEn, p.lastNameEn].filter(Boolean).join(' ') || p.fullNameAr || 'Patient';
  const nameAr = p.fullNameAr || [p.firstNameAr, p.middleNameAr, p.lastNameAr].filter(Boolean).join(' ');
  return {
    oid: p.oid, name, nameAr, mrn: p.mrn ?? '', mobile: p.mobile ?? '', identity: p.identityNumber ?? '',
    age: p.age ?? null, gender: p.genderName ?? '',
    search: `${name} ${nameAr} ${p.mrn ?? ''} ${p.mobile ?? ''} ${p.identityNumber ?? ''}`.toLowerCase(),
  };
}
