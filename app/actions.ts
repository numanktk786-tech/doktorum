'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getUser, logout, reachPhone, requestOtp, verifyOtp, type LoginTarget } from '@/lib/auth';
import { notifyUser, smsQuietly } from '@/lib/notify';
import { isValidEmail, normaliseEmail } from '@/lib/email';
import { audit } from '@/lib/audit';
import { bookableKinds, getSettings } from '@/lib/settings';
import { getContact } from '@/lib/contact';
import {
  addDays, bookingRef, canPatientChange, cancellationFee, complaintRef, doctorLines, fmtDate, fmtTime, isDateString, isValidPkMobile,
  isValidSlot, labLines, normalisePhone, parseBookingRef, pktDateOf, pktInstant, refundAfterCancel, sum, WINDOWS, type Line
} from '@/lib/rules';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const fail = (error: unknown): { ok: false; error: string } => {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message || 'Please check the form.' };
  if (error instanceof Error && !(error instanceof Prisma.PrismaClientKnownRequestError)) return { ok: false, error: error.message };
  console.error(error);
  return { ok: false, error: 'Something went wrong. Please try again.' };
};

const notify = smsQuietly;

// ---------- login ----------

/** Reads what the person typed on the login page as a mobile number or an email address. */
function loginTarget(kind: string, raw: string): LoginTarget {
  if (kind === 'email') {
    const value = normaliseEmail(raw);
    if (!isValidEmail(value)) throw new Error('Enter an email address like name@gmail.com.');
    return { kind: 'email', value };
  }
  const value = normalisePhone(raw);
  if (!isValidPkMobile(value)) throw new Error('Enter a mobile number like 03001234567.');
  return { kind: 'phone', value };
}

export async function requestCodeAction(kind: 'phone' | 'email', raw: string): Promise<Result<{ devCode?: string }>> {
  try {
    return { ok: true, ...(await requestOtp(loginTarget(kind, raw))) };
  } catch (e) {
    return fail(e);
  }
}

export async function verifyCodeAction(kind: 'phone' | 'email', raw: string, code: string, name: string, rawContact = ''): Promise<Result> {
  try {
    const to = loginTarget(kind, raw);
    if (!/^\d{6}$/.test(code) && code.length < 16) throw new Error('Enter the 6-digit code.');
    if (code.length > 200) throw new Error('Enter the 6-digit code.');
    let contact = '';
    if (kind === 'email' && rawContact.trim()) {
      contact = normalisePhone(rawContact);
      if (!isValidPkMobile(contact)) throw new Error('Enter your mobile number like 03001234567.');
    }
    const user = await verifyOtp(to, code, name.trim().slice(0, 80), contact);
    await audit(user, 'Logged in', 'User', user.id);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** People who log in by email keep a mobile number on file for booking updates. */
export async function setContactPhoneAction(form: FormData): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error('Please log in again.');
    const phone = normalisePhone(String(form.get('contactPhone') ?? ''));
    if (!isValidPkMobile(phone)) throw new Error('Enter a mobile number like 03001234567.');
    await db.user.update({ where: { id: user.id }, data: { contactPhone: phone } });
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function logoutAction() {
  await logout();
  revalidatePath('/', 'layout');
}

export async function setLangAction(lang: 'en' | 'ur') {
  (await cookies()).set('lang', lang === 'ur' ? 'ur' : 'en', { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}

// ---------- booking ----------

const BookingInput = z.object({
  kind: z.enum(['DOCTOR', 'NURSING', 'LAB']),
  providerId: z.string().optional(),
  mode: z.enum(['CLINIC', 'HOME', 'REMOTE']).optional(),
  startsAt: z.string().optional(),
  date: z.string().optional(),
  windowIndex: z.number().int().min(0).max(WINDOWS.length - 1).optional(),
  catalogIds: z.array(z.string()).max(20).default([]),
  area: z.string().max(10).optional(),
  address: z.string().max(200).optional(),
  patient: z.string().max(40),
  patientName: z.string().max(80).optional(),
  notes: z.string().max(1000).optional(),
  payMethod: z.enum(['CASH', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA']),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please accept the consent statement.' }) })
});
export type BookingInput = z.input<typeof BookingInput>;

export async function createBookingAction(raw: BookingInput): Promise<Result<{ ref: string }>> {
  try {
    const user = await getUser();
    if (!user) throw new Error('Please log in to confirm your booking.');
    const input = BookingInput.parse(raw);
    if (!(await bookableKinds())[input.kind]) throw new Error('This service is not bookable at the moment.');
    const cfg = await getSettings();
    const now = new Date();
    const lastDay = addDays(pktDateOf(now), cfg.bookingDaysAhead);

    let lines: Line[];
    let startsAt: Date;
    let windowEnd: Date | null = null;
    let providerId: string | null = null;
    let needsAddress = true;

    if (input.kind === 'DOCTOR') {
      const p = await db.provider.findUnique({ where: { id: input.providerId ?? '' } });
      if (!p || p.type !== 'DOCTOR' || p.verification !== 'VERIFIED' || !p.registrationValidUntil || p.registrationValidUntil < now)
        throw new Error('This doctor is not available for booking.');
      if (!input.mode || !p.modes.includes(input.mode)) throw new Error('Choose a consultation type this doctor offers.');
      startsAt = new Date(input.startsAt ?? '');
      if (Number.isNaN(startsAt.getTime()) || !isValidSlot(p, startsAt, now) || pktDateOf(startsAt) > lastDay)
        throw new Error('That time is not available. Please pick another slot.');
      lines = doctorLines(p, input.mode, cfg);
      providerId = p.id;
      needsAddress = input.mode === 'HOME';
      if (needsAddress && input.area && !p.areas.includes(input.area)) throw new Error(`${p.name} does not visit sector ${input.area}.`);
    } else {
      if (!input.date || !isDateString(input.date) || input.windowIndex === undefined) throw new Error('Choose a date and arrival window.');
      const [h1, h2] = WINDOWS[input.windowIndex];
      startsAt = pktInstant(input.date, h1);
      windowEnd = pktInstant(input.date, h2);
      if (startsAt.getTime() - now.getTime() < 60 * 60_000 || input.date > lastDay) throw new Error('That arrival window is no longer available.');
      const items = await db.catalogItem.findMany({ where: { id: { in: input.catalogIds }, kind: input.kind, active: true }, orderBy: { sortOrder: 'asc' } });
      if (items.length !== new Set(input.catalogIds).size) throw new Error('One of the chosen services is no longer offered.');
      if (input.kind === 'NURSING') {
        if (items.length !== 1) throw new Error('Choose one nursing service.');
        lines = [{ label: items[0].name, amount: items[0].price, catalogItemId: items[0].id }];
      } else lines = labLines(items, cfg);
    }

    let area: string | null = null;
    let address: string | null = null;
    if (needsAddress) {
      area = input.area ?? '';
      address = (input.address ?? '').trim();
      if (!(await db.area.findFirst({ where: { code: area, active: true } }))) throw new Error('Choose a sector we currently serve.');
      if (address.length < 5) throw new Error('Enter your house, street and a landmark.');
    }

    let patientName = user.name || 'Account holder';
    if (input.patient.startsWith('family:')) {
      const f = await db.familyMember.findFirst({ where: { id: input.patient.slice(7), userId: user.id } });
      if (!f) throw new Error('Choose a family member from your account.');
      patientName = f.name;
    } else if (input.patient === 'other') {
      patientName = (input.patientName ?? '').trim();
      if (patientName.length < 2) throw new Error("Enter the patient's name.");
    }

    const booking = await db.$transaction(async tx => {
      const b = await tx.booking.create({
        data: {
          kind: input.kind, userId: user.id, patientName, providerId, mode: input.kind === 'DOCTOR' ? input.mode : null,
          startsAt, windowEnd, area, address, notes: input.notes?.trim() || null, payMethod: input.payMethod, total: sum(lines),
          lines: { create: lines }, events: { create: { status: 'CONFIRMED', actor: 'Patient' } }
        }
      });
      if (providerId) await tx.slotClaim.create({ data: { providerId, startsAt, bookingId: b.id } });
      await tx.consent.create({ data: { userId: user.id, type: 'BOOKING_DATA_SHARING', granted: true } });
      return b;
    });

    const ref = bookingRef(booking.number);
    await audit(user, 'Booking created', 'Booking', ref, `${input.kind}, Rs ${booking.total}`);
    const { whatsapp } = await getContact();
    await notifyUser(user, `DOKTORUM: booking ${ref} confirmed for ${fmtDate(startsAt)}, ${fmtTime(startsAt)}. Total Rs ${booking.total}.${whatsapp ? ` Questions? WhatsApp ${whatsapp}` : ''}`);
    revalidatePath('/bookings');
    return { ok: true, ref };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { ok: false, error: 'Sorry, that slot was just taken. Please pick another time.' };
    return fail(e);
  }
}

async function ownBooking(ref: string) {
  const user = await getUser();
  if (!user) throw new Error('Please log in.');
  const number = parseBookingRef(ref);
  const b = number ? await db.booking.findUnique({ where: { number }, include: { provider: true } }) : null;
  if (!b || b.userId !== user.id) throw new Error('Booking not found.');
  return { user, b };
}

export async function cancelBookingAction(ref: string): Promise<Result<{ fee: number }>> {
  try {
    const { user, b } = await ownBooking(ref);
    if (!canPatientChange(b.status)) throw new Error('This booking can no longer be cancelled online. Please contact support.');
    const cfg = await getSettings();
    const fee = cancellationFee(b.total, b.startsAt, new Date(), { freeHours: cfg.cancelFreeHours, latePercent: cfg.cancelLatePercent });
    const paid = b.payStatus === 'PAID';
    const refund = refundAfterCancel(b.total, fee, paid);
    await db.$transaction([
      db.slotClaim.deleteMany({ where: { bookingId: b.id } }),
      db.booking.update({
        where: { id: b.id },
        data: { status: 'CANCELLED', cancellationFee: fee, ...(paid && refund > 0 ? { refundAmount: refund, payStatus: 'REFUND_PENDING' } : {}), events: { create: { status: 'CANCELLED', actor: 'Patient', note: `Cancellation charge Rs ${fee}` } } }
      })
    ]);
    await audit(user, 'Booking cancelled', 'Booking', ref, `Charge Rs ${fee}, refund Rs ${refund}`);
    await notifyUser(user, `DOKTORUM: booking ${ref} is cancelled.${fee ? ` Cancellation charge Rs ${fee}.` : ''}`);
    revalidatePath('/bookings');
    return { ok: true, fee };
  } catch (e) {
    return fail(e);
  }
}

export async function rescheduleBookingAction(ref: string, startsAtIso: string): Promise<Result> {
  try {
    const { user, b } = await ownBooking(ref);
    if (b.kind !== 'DOCTOR' || !b.provider) throw new Error('Only doctor appointments can be rescheduled online.');
    if (!canPatientChange(b.status)) throw new Error('This booking can no longer be rescheduled.');
    const cfg = await getSettings();
    const now = new Date();
    const startsAt = new Date(startsAtIso);
    if (cancellationFee(1, b.startsAt, now, { freeHours: cfg.cancelFreeHours, latePercent: 100 }) > 0)
      throw new Error(`Bookings can be moved up to ${cfg.cancelFreeHours} hours before the visit.`);
    if (Number.isNaN(startsAt.getTime()) || !isValidSlot(b.provider, startsAt, now) || pktDateOf(startsAt) > addDays(pktDateOf(now), cfg.bookingDaysAhead))
      throw new Error('That time is not available.');
    await db.$transaction([
      db.slotClaim.deleteMany({ where: { bookingId: b.id } }),
      db.slotClaim.create({ data: { providerId: b.provider.id, startsAt, bookingId: b.id } }),
      db.booking.update({ where: { id: b.id }, data: { startsAt, events: { create: { status: b.status, actor: 'Patient', note: `Rescheduled from ${b.startsAt.toISOString()}` } } } })
    ]);
    await audit(user, 'Booking rescheduled', 'Booking', ref, `${b.startsAt.toISOString()} → ${startsAt.toISOString()}`);
    await notifyUser(user, `DOKTORUM: booking ${ref} moved to ${fmtDate(startsAt)}, ${fmtTime(startsAt)}.`);
    revalidatePath('/bookings');
    return { ok: true };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { ok: false, error: 'Sorry, that slot was just taken.' };
    return fail(e);
  }
}

export async function feedbackAction(ref: string, rating: number, feedback: string): Promise<Result> {
  try {
    const { user, b } = await ownBooking(ref);
    if (!['COMPLETED', 'DELIVERED'].includes(b.status)) throw new Error('Feedback opens once the visit is complete.');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('Choose a rating from 1 to 5.');
    await db.booking.update({ where: { id: b.id }, data: { rating, feedback: feedback.trim().slice(0, 1000) || null } });
    await audit(user, 'Feedback left', 'Booking', ref, `${rating}/5`);
    revalidatePath('/bookings');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- account ----------

export async function addFamilyAction(form: FormData): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error('Please log in.');
    const name = String(form.get('name') ?? '').trim().slice(0, 80);
    const relation = String(form.get('relation') ?? '').trim().slice(0, 30);
    if (name.length < 2) throw new Error('Enter a name.');
    await db.familyMember.create({ data: { userId: user.id, name, relation: relation || 'Other' } });
    await audit(user, 'Family member added', 'User', user.id);
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeFamilyAction(id: string): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error('Please log in.');
    await db.familyMember.deleteMany({ where: { id, userId: user.id } });
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setConsentAction(type: 'SHARE_RECORDS' | 'SMS_UPDATES', granted: boolean): Promise<Result> {
  try {
    const user = await getUser();
    if (!user) throw new Error('Please log in.');
    if (!['SHARE_RECORDS', 'SMS_UPDATES'].includes(type)) throw new Error('Unknown consent.');
    await db.consent.create({ data: { userId: user.id, type, granted } });
    await audit(user, granted ? 'Consent given' : 'Consent withdrawn', 'Consent', user.id, type);
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- complaints ----------

export async function complaintAction(form: FormData): Promise<Result<{ ref: string }>> {
  try {
    const user = await getUser();
    const type = String(form.get('type') ?? '').slice(0, 60);
    const text = String(form.get('text') ?? '').trim().slice(0, 3000);
    const bookingRefText = String(form.get('bookingRef') ?? '').trim().toUpperCase().slice(0, 20);
    const contact = user ? reachPhone(user) : normalisePhone(String(form.get('contact') ?? ''));
    if (!type) throw new Error('Choose a type.');
    if (text.length < 10) throw new Error('Please describe what happened.');
    if (!user && !isValidPkMobile(contact)) throw new Error('Enter a mobile number so we can reach you.');
    const c = await db.complaint.create({ data: { userId: user?.id, contact, type, text, bookingRef: bookingRefText || null } });
    const ref = complaintRef(c.number);
    await audit(user, 'Complaint raised', 'Complaint', ref, type);
    await notify(contact, `DOKTORUM: we received your request ${ref}. Our team will contact you.`);
    revalidatePath('/help');
    return { ok: true, ref };
  } catch (e) {
    return fail(e);
  }
}

// ---------- provider applications ----------

const ProviderInput = z.object({
  type: z.enum(['DOCTOR', 'NURSE', 'LHV', 'PHYSIOTHERAPIST', 'LAB_TECHNICIAN', 'PHLEBOTOMIST', 'CAREGIVER', 'HOMEOPATH', 'PSYCHOLOGIST']),
  name: z.string().trim().min(3, 'Enter your full name.').max(80),
  phone: z.string().transform(normalisePhone).refine(isValidPkMobile, 'Enter a mobile number like 03001234567.'),
  cnic: z.string().trim().regex(/^\d{5}-?\d{7}-?\d$/, 'Enter your CNIC as 12345-1234567-1.'),
  registrationNo: z.string().trim().max(40).optional(),
  registrationValidUntil: z.string().optional(),
  qualifications: z.string().trim().min(2, 'Enter your qualifications.').max(200),
  specialty: z.string().max(60).optional(),
  fee: z.coerce.number().int().min(0).max(100000),
  areas: z.array(z.string()).max(20),
  modes: z.array(z.enum(['CLINIC', 'HOME', 'REMOTE'])).max(3),
  clinicAddress: z.string().max(200).optional()
});

export async function applyProviderAction(form: FormData): Promise<Result> {
  try {
    const input = ProviderInput.parse({
      type: form.get('type'), name: form.get('name'), phone: form.get('phone') ?? '', cnic: form.get('cnic') ?? '',
      registrationNo: form.get('registrationNo') || undefined, registrationValidUntil: form.get('registrationValidUntil') || undefined,
      qualifications: form.get('qualifications') ?? '', specialty: form.get('specialty') || undefined, fee: form.get('fee') || 0,
      areas: form.getAll('areas').map(String), modes: form.getAll('modes').map(String), clinicAddress: form.get('clinicAddress') || undefined
    });
    const licensed = ['DOCTOR', 'NURSE', 'LHV', 'HOMEOPATH'].includes(input.type);
    if (licensed && (!input.registrationNo || !input.registrationValidUntil)) throw new Error('Enter your registration number and its validity date.');
    if (input.registrationValidUntil && !isDateString(input.registrationValidUntil)) throw new Error('Enter a valid registration date.');
    const areas = (await db.area.findMany({ where: { code: { in: input.areas } } })).map(a => a.code);
    const modes = input.modes.length ? input.modes : ['HOME' as const];
    const fee = input.fee || null;
    await db.provider.create({
      data: {
        type: input.type, name: input.name, phone: input.phone, cnic: input.cnic, registrationNo: input.registrationNo || null,
        registrationValidUntil: input.registrationValidUntil ? pktInstant(input.registrationValidUntil, 23, 59) : null,
        qualifications: input.qualifications, specialty: input.specialty || null, areas, modes,
        feeClinic: modes.includes('CLINIC') ? fee : null, feeHome: modes.includes('HOME') ? fee : null, feeRemote: modes.includes('REMOTE') ? fee : null,
        clinicAddress: input.clinicAddress || null, workDays: [1, 2, 3, 4, 5], verification: 'UNDER_REVIEW'
      }
    });
    await audit(await getUser(), 'Provider application submitted', 'Provider', null, `${input.name} (${input.type})`);
    await notify(input.phone, 'DOKTORUM: we received your application. Our team will contact you to verify your documents.');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
