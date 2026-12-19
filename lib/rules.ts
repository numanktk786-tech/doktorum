// Pure business rules: no database or framework imports, so they can be unit-tested.

/** Islamabad is UTC+5 all year (no daylight saving). */
export const PKT_OFFSET = '+05:00';

export const MODE_LABEL = { CLINIC: 'Clinic visit', HOME: 'Home visit', REMOTE: 'Phone consultation' } as const;
export type Mode = keyof typeof MODE_LABEL;

export const PAY_LABEL = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa'
} as const;
export type PayMethod = keyof typeof PAY_LABEL;

export const PAY_NOTE: Record<PayMethod, string> = {
  CASH: 'Pay the provider at the visit. Marked paid after finance reconciles the collection.',
  BANK_TRANSFER: 'Transfer to the account on your receipt. Marked paid after the bank statement is reconciled.',
  JAZZCASH: 'Pay in the JazzCash app. Marked paid only after JazzCash confirms the payment.',
  EASYPAISA: 'Pay in the Easypaisa app. Marked paid only after Easypaisa confirms the payment.'
};

/** Visit arrival windows for nursing and lab collection, as [startHour, endHour] in PKT. */
export const WINDOWS: [number, number][] = [[8, 10], [10, 12], [12, 14], [14, 16], [16, 18]];

export const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirmed',
  ASSIGNED: 'Assigned',
  ON_THE_WAY: 'On the way',
  IN_PROGRESS: 'In progress',
  SAMPLE_COLLECTED: 'Sample collected',
  RECEIVED_BY_LAB: 'Received by lab',
  PROCESSING: 'Processing',
  REPORT_READY: 'Report ready',
  DELIVERED: 'Delivered',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show'
};

export const LAB_FLOW = ['CONFIRMED', 'ASSIGNED', 'SAMPLE_COLLECTED', 'RECEIVED_BY_LAB', 'PROCESSING', 'REPORT_READY', 'DELIVERED'] as const;
export const HOME_FLOW = ['CONFIRMED', 'ASSIGNED', 'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED'] as const;
export const SIMPLE_FLOW = ['CONFIRMED', 'COMPLETED'] as const;

export function flowFor(kind: string, mode?: string | null): readonly string[] {
  if (kind === 'LAB') return LAB_FLOW;
  if (kind === 'NURSING' || mode === 'HOME') return HOME_FLOW;
  return SIMPLE_FLOW;
}

/**
 * The next status an operator may move a booking to, or null.
 * REPORT_READY is excluded: it is reached only through report approval.
 */
export function nextStatus(kind: string, mode: string | null | undefined, status: string): string | null {
  const flow = flowFor(kind, mode);
  const i = flow.indexOf(status);
  if (i < 0 || i === flow.length - 1) return null;
  const next = flow[i + 1];
  return next === 'REPORT_READY' ? null : next;
}

export const TERMINAL = ['COMPLETED', 'DELIVERED', 'CANCELLED', 'NO_SHOW'];
/** A patient may cancel or reschedule only before anyone is on the way or a sample is taken. */
export const canPatientChange = (status: string) => status === 'CONFIRMED' || status === 'ASSIGNED';

export const isValidPkMobile = (phone: string) => /^03\d{9}$/.test(phone);
export const normalisePhone = (raw: string) => {
  const digits = raw.replace(/[\s-]/g, '');
  if (/^\+923\d{9}$/.test(digits)) return '0' + digits.slice(3);
  if (/^923\d{9}$/.test(digits)) return '0' + digits.slice(2);
  return digits;
};

export const bookingRef = (n: number) => `DK-${String(n).padStart(6, '0')}`;
export const complaintRef = (n: number) => `CS-${String(n).padStart(5, '0')}`;
export const parseBookingRef = (ref: string) => {
  const m = /^DK-(\d+)$/i.exec(ref.trim());
  return m ? Number(m[1]) : null;
};

export const rs = (n: number) => 'Rs ' + n.toLocaleString('en-PK');

// ---------- time ----------

const pad = (n: number) => String(n).padStart(2, '0');

/** A PKT wall-clock date and hour/minute as an absolute instant. */
export const pktInstant = (date: string, hour: number, minute = 0) =>
  new Date(`${date}T${pad(hour)}:${pad(minute)}:00${PKT_OFFSET}`);

/** YYYY-MM-DD of an instant in PKT. */
export const pktDateOf = (d: Date) => new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/** Day of week (0 = Sunday) of a PKT calendar date. */
export const pktWeekday = (date: string) => pktInstant(date, 12).getUTCDay();

export const addDays = (date: string, n: number) => pktDateOf(new Date(pktInstant(date, 12).getTime() + n * 86400_000));

export const isDateString = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(pktInstant(s, 12).getTime());

export function fmtDate(d: Date) {
  return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', day: 'numeric', month: 'short' });
}
export function fmtTime(d: Date) {
  return d.toLocaleTimeString('en-US', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit' }).toLowerCase();
}
export function fmtDateTime(d: Date) {
  return d.toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export const fmtWindow = (start: Date, end?: Date | null) => (end ? `${fmtTime(start)}–${fmtTime(end)}` : fmtTime(start));

// ---------- doctor slots ----------

export interface Schedule {
  workDays: number[];
  startHour: number;
  endHour: number;
  slotMinutes: number;
  /** PKT dates (YYYY-MM-DD) the provider is not working. */
  daysOff?: string[];
}

/**
 * Bookable slot start times for one PKT date. Slots starting less than
 * `leadMinutes` from `now` are left out; `taken` holds start times already claimed.
 */
export function slotsForDate(s: Schedule, date: string, now: Date, taken: Set<number>, leadMinutes = 60) {
  if (!s.workDays.includes(pktWeekday(date)) || s.slotMinutes <= 0 || s.daysOff?.includes(date)) return [];
  const out: { startsAt: Date; taken: boolean }[] = [];
  for (let m = s.startHour * 60; m + s.slotMinutes <= s.endHour * 60; m += s.slotMinutes) {
    const startsAt = pktInstant(date, Math.floor(m / 60), m % 60);
    if (startsAt.getTime() - now.getTime() < leadMinutes * 60_000) continue;
    out.push({ startsAt, taken: taken.has(startsAt.getTime()) });
  }
  return out;
}

/** True when `startsAt` is exactly one of the provider's slot starts on its PKT date. */
export function isValidSlot(s: Schedule, startsAt: Date, now: Date) {
  const date = pktDateOf(startsAt);
  return slotsForDate(s, date, now, new Set()).some(x => x.startsAt.getTime() === startsAt.getTime());
}

// ---------- pricing ----------

export interface Fees {
  feeClinic?: number | null;
  feeHome?: number | null;
  feeRemote?: number | null;
}
export interface PriceSettings {
  homeSurcharge: number;
  collectionFee: number;
}
export type Line = { label: string; amount: number; catalogItemId?: string };

export function feeFor(p: Fees, mode: Mode): number | null {
  const v = mode === 'CLINIC' ? p.feeClinic : mode === 'HOME' ? p.feeHome : p.feeRemote;
  return typeof v === 'number' && v > 0 ? v : null;
}

export function doctorLines(p: Fees, mode: Mode, cfg: PriceSettings): Line[] {
  const fee = feeFor(p, mode);
  if (fee === null) throw new Error('This doctor does not offer that consultation type');
  const lines: Line[] = [{ label: `${MODE_LABEL[mode]} fee`, amount: fee }];
  if (mode === 'HOME' && cfg.homeSurcharge > 0) lines.push({ label: 'Home-visit travel surcharge', amount: cfg.homeSurcharge });
  return lines;
}

export function labLines(tests: { id: string; name: string; price: number }[], cfg: PriceSettings): Line[] {
  if (!tests.length) throw new Error('Choose at least one test');
  const lines: Line[] = tests.map(t => ({ label: t.name, amount: t.price, catalogItemId: t.id }));
  if (cfg.collectionFee > 0) lines.push({ label: 'Home collection fee', amount: cfg.collectionFee });
  return lines;
}

export const sum = (lines: { amount: number }[]) => lines.reduce((a, l) => a + l.amount, 0);

// ---------- cancellation ----------

export interface CancelPolicy {
  freeHours: number;
  latePercent: number;
}

/** Charge for cancelling a booking that starts at `startsAt`, decided at `now`. */
export function cancellationFee(total: number, startsAt: Date, now: Date, p: CancelPolicy) {
  const hoursLeft = (startsAt.getTime() - now.getTime()) / 3600_000;
  return hoursLeft >= p.freeHours ? 0 : Math.round((total * p.latePercent) / 100);
}

/** Refund owed after cancellation: only money already received is refunded. */
export const refundAfterCancel = (total: number, fee: number, paid: boolean) => (paid ? Math.max(0, total - fee) : 0);

// ---------- WhatsApp ----------

/** Click-to-chat link for a Pakistani mobile (03XXXXXXXXX), optionally with a pre-filled message. */
export const waLink = (pkMobile: string, text?: string) =>
  `https://wa.me/92${pkMobile.replace(/^0/, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

/** 03001234567 → 0300 1234567 */
export const fmtPhone = (pk: string) => (/^03\d{9}$/.test(pk) ? `${pk.slice(0, 4)} ${pk.slice(4)}` : pk);
