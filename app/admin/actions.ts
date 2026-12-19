'use server';

import { revalidatePath } from 'next/cache';
import type { BookingStatus, ConsultMode, ProviderType, Role } from '@prisma/client';
import { db } from '@/lib/db';
import { requireRole, reachPhone, who } from '@/lib/auth';
import { notifyUser, smsQuietly } from '@/lib/notify';
import { isValidEmail, normaliseEmail, sendEmail } from '@/lib/email';
import { audit } from '@/lib/audit';
import { sendSms } from '@/lib/sms';
import { DEFAULTS, type SettingKey } from '@/lib/settings';
import { complaintRef, isDateString, pktDateOf, isValidPkMobile, nextStatus, normalisePhone, parseBookingRef, pktInstant, STATUS_LABEL, TERMINAL } from '@/lib/rules';
import type { Result } from '../actions';
import { AREAS, seedBase } from '@/prisma/base';
import { importSaeed } from '@/prisma/partners/saeed';

const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' });

async function findBooking(ref: string) {
  const number = parseBookingRef(ref);
  const b = number ? await db.booking.findUnique({ where: { number }, include: { user: true } }) : null;
  if (!b) throw new Error('Booking not found.');
  return b;
}

const STAFF_FOR: Record<string, ProviderType[]> = {
  NURSING: ['NURSE', 'LHV', 'CAREGIVER', 'PHYSIOTHERAPIST'],
  LAB: ['PHLEBOTOMIST', 'LAB_TECHNICIAN']
};

export async function assignStaffAction(ref: string, staffId: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'DISPATCHER']);
    const b = await findBooking(ref);
    const allowed = STAFF_FOR[b.kind];
    if (!allowed) throw new Error('Doctor bookings are served by the booked doctor.');
    if (b.status !== 'CONFIRMED' && b.status !== 'ASSIGNED') throw new Error('Staff can only be changed before the visit starts.');
    const staff = await db.provider.findFirst({ where: { id: staffId, verification: 'VERIFIED', type: { in: allowed } } });
    if (!staff) throw new Error('Choose verified staff of the right type.');
    if (b.area && !staff.areas.includes(b.area)) throw new Error(`${staff.name} does not cover sector ${b.area}.`);
    await db.booking.update({
      where: { id: b.id },
      data: { assignedStaffId: staff.id, status: 'ASSIGNED', events: { create: { status: 'ASSIGNED', actor: who(actor), note: staff.name } } }
    });
    await audit(actor, 'Staff assigned', 'Booking', ref, staff.name);
    await notifyUser(b.user, `DOKTORUM: ${staff.name} will visit for booking ${ref}.`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function advanceStatusAction(ref: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'DISPATCHER']);
    const b = await findBooking(ref);
    const next = nextStatus(b.kind, b.mode, b.status);
    if (!next) throw new Error('No further step is available here.');
    if (next !== 'CONFIRMED' && b.kind !== 'DOCTOR' && !b.assignedStaffId) throw new Error('Assign staff first.');
    const moved = await db.booking.updateMany({ where: { id: b.id, status: b.status }, data: { status: next as BookingStatus } });
    if (!moved.count) throw new Error('This booking changed. Refresh and try again.');
    await db.bookingEvent.create({ data: { bookingId: b.id, status: next as BookingStatus, actor: who(actor) } });
    await audit(actor, 'Status changed', 'Booking', ref, `${STATUS_LABEL[b.status]} → ${STATUS_LABEL[next]}`);
    if (['ON_THE_WAY', 'COMPLETED', 'DELIVERED'].includes(next)) await notifyUser(b.user, `DOKTORUM: booking ${ref} is now ${STATUS_LABEL[next].toLowerCase()}.`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function noShowAction(ref: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'DISPATCHER']);
    const b = await findBooking(ref);
    if (TERMINAL.includes(b.status)) throw new Error('This booking is already closed.');
    await db.$transaction([
      db.slotClaim.deleteMany({ where: { bookingId: b.id } }),
      db.booking.update({ where: { id: b.id }, data: { status: 'NO_SHOW', events: { create: { status: 'NO_SHOW', actor: who(actor) } } } })
    ]);
    await audit(actor, 'Marked no-show', 'Booking', ref);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function approveReportAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const ref = String(form.get('ref') ?? '');
    const reviewerName = String(form.get('reviewerName') ?? '').trim();
    const reviewerRegistration = String(form.get('reviewerRegistration') ?? '').trim();
    const summary = String(form.get('summary') ?? '').trim();
    if (form.get('confirm') !== 'on') throw new Error('The reviewer must confirm they authorise release.');
    if (reviewerName.length < 3 || reviewerRegistration.length < 3) throw new Error("Enter the authorised reviewer's name and registration number.");
    if (summary.length < 5) throw new Error('Enter the report findings.');
    const b = await findBooking(ref);
    if (b.kind !== 'LAB' || b.status !== 'PROCESSING') throw new Error('A report can be released only for a lab sample in processing.');
    await db.$transaction([
      db.report.create({ data: { bookingId: b.id, reviewerName, reviewerRegistration, summary, approvedBy: who(actor) } }),
      db.booking.update({ where: { id: b.id }, data: { status: 'REPORT_READY', events: { create: { status: 'REPORT_READY', actor: who(actor), note: `Approved by ${reviewerName}` } } } })
    ]);
    await audit(actor, 'Report approved and released', 'Booking', ref, `Reviewer ${reviewerName} (${reviewerRegistration})`);
    await notifyUser(b.user, `DOKTORUM: your lab report for ${ref} is ready in your account.`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reconcilePaymentAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'FINANCE']);
    const ref = String(form.get('ref') ?? '');
    const evidence = String(form.get('evidence') ?? '').trim();
    if (evidence.length < 3) throw new Error('Enter the receipt, transaction or statement reference you checked.');
    const b = await findBooking(ref);
    const updated = await db.booking.updateMany({ where: { id: b.id, payStatus: 'PENDING', status: { not: 'CANCELLED' } }, data: { payStatus: 'PAID', paymentRef: evidence.slice(0, 80) } });
    if (!updated.count) throw new Error('This booking is not awaiting payment.');
    await audit(actor, 'Payment reconciled', 'Booking', ref, `Rs ${b.total} via ${b.payMethod}, evidence ${evidence}`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function markRefundedAction(ref: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'FINANCE']);
    const b = await findBooking(ref);
    if (b.payStatus !== 'REFUND_PENDING') throw new Error('No refund is pending for this booking.');
    await db.booking.update({ where: { id: b.id }, data: { payStatus: 'REFUNDED' } });
    await audit(actor, 'Refund paid', 'Booking', ref, `Rs ${b.refundAmount ?? 0}`);
    await notifyUser(b.user, `DOKTORUM: your refund of Rs ${b.refundAmount ?? 0} for ${ref} has been sent.`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reviewProviderAction(id: string, decision: 'VERIFIED' | 'REJECTED', note: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const p = await db.provider.findUnique({ where: { id } });
    if (!p || p.verification !== 'UNDER_REVIEW') throw new Error('This application has already been reviewed.');
    if (decision === 'VERIFIED') {
      const licensed = ['DOCTOR', 'NURSE', 'LHV', 'HOMEOPATH'].includes(p.type);
      if (licensed && (!p.registrationNo || !p.registrationValidUntil)) throw new Error('A registration number and validity date are required. Add them with “Edit details”.');
      if (p.type === 'DOCTOR') {
        if (p.modes.length === 0) throw new Error('Choose at least one consultation type.');
        const missing = p.modes.filter(m => !(m === 'CLINIC' ? p.feeClinic : m === 'HOME' ? p.feeHome : p.feeRemote));
        if (missing.length) throw new Error('Set a fee for every consultation type before verifying.');
        if (p.workDays.length === 0 || p.endHour <= p.startHour) throw new Error('Set working days and hours before verifying.');
        if (p.modes.includes('HOME') && p.areas.length === 0) throw new Error('Choose the sectors this doctor visits for home visits.');
      }
      if (p.registrationValidUntil && p.registrationValidUntil < new Date()) throw new Error('The registration has expired.');
      if (note.trim().length < 5) throw new Error('Record what you checked (for example the PM&DC lookup and documents seen).');
    }
    await db.provider.update({ where: { id }, data: { verification: decision, verifiedAt: new Date(), verifiedBy: who(actor), reviewNote: note.trim().slice(0, 500) || null } });
    await audit(actor, decision === 'VERIFIED' ? 'Provider verified' : 'Provider rejected', 'Provider', id, `${p.name} (${p.type}). ${note.trim()}`);
    await smsQuietly(p.phone, decision === 'VERIFIED' ? 'DOKTORUM: your profile is verified and now live.' : 'DOKTORUM: we could not verify your application. Our team will contact you.');
    revalidatePath('/admin', 'layout');
    revalidatePath('/doctors');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function complaintAssignAction(id: string, assignee: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'DISPATCHER']);
    const c = await db.complaint.update({ where: { id }, data: { assignee: assignee.slice(0, 60), status: 'IN_PROGRESS' } });
    await audit(actor, 'Complaint assigned', 'Complaint', complaintRef(c.number), assignee);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function complaintResolveAction(id: string, resolution: string): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN', 'DISPATCHER']);
    if (resolution.trim().length < 5) throw new Error('Describe how it was resolved.');
    const c = await db.complaint.update({ where: { id }, data: { status: 'RESOLVED', resolution: resolution.trim().slice(0, 1000) } });
    await audit(actor, 'Complaint resolved', 'Complaint', complaintRef(c.number), resolution.trim());
    if (c.contact) await smsQuietly(c.contact, `DOKTORUM: your request ${complaintRef(c.number)} is resolved. Reply to support if you need more help.`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleServiceAction(kind: 'DOCTOR' | 'NURSING' | 'LAB', bookable: boolean): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    await db.serviceSetting.upsert({ where: { kind }, update: { bookable, updatedBy: who(actor) }, create: { kind, bookable, updatedBy: who(actor) } });
    await audit(actor, bookable ? 'Service made bookable' : 'Service paused', 'ServiceSetting', kind);
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveSettingsAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const changes: string[] = [];
    for (const key of Object.keys(DEFAULTS) as SettingKey[]) {
      const raw = form.get(key);
      if (raw === null || raw === '') continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0 || value > 1_000_000) throw new Error(`Invalid value for ${key}.`);
      if (key === 'cancelLatePercent' && value > 100) throw new Error('The late cancellation charge cannot exceed 100%.');
      await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
      changes.push(`${key}=${value}`);
    }
    await audit(actor, 'Settings changed', 'Setting', null, changes.join(', '));
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveCatalogItemAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const id = String(form.get('id') ?? '');
    const price = Number(form.get('price'));
    const active = form.get('active') === 'on';
    if (!Number.isInteger(price) || price < 0) throw new Error('Enter a whole-rupee price.');
    const item = await db.catalogItem.update({ where: { id }, data: { price, active } });
    await audit(actor, 'Catalogue item changed', 'CatalogItem', id, `${item.name}: Rs ${price}, ${active ? 'active' : 'inactive'}`);
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setRoleAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const raw = String(form.get('login') ?? form.get('phone') ?? '').trim();
    const role = String(form.get('role') ?? '') as Role;
    let where: { phone: string } | { email: string };
    if (raw.includes('@')) {
      const email = normaliseEmail(raw);
      if (!isValidEmail(email)) throw new Error('Enter an email address like name@gmail.com.');
      where = { email };
    } else {
      const phone = normalisePhone(raw);
      if (!isValidPkMobile(phone)) throw new Error('Enter a mobile number like 03001234567, or an email address.');
      where = { phone };
    }
    if (!['PATIENT', 'PROVIDER', 'DISPATCHER', 'FINANCE', 'ADMIN'].includes(role)) throw new Error('Choose a role.');
    const u = await db.user.findUnique({ where });
    if (!u) throw new Error('That person must log in once (with this mobile number or email) before a role can be given.');
    if (u.id === actor.id && role !== 'ADMIN') throw new Error('You cannot remove your own admin role.');
    await db.user.update({ where: { id: u.id }, data: { role } });
    await audit(actor, 'Role changed', 'User', u.id, `${'phone' in where ? where.phone : where.email} → ${role}`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const int = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === '' ? null : Math.round(Number(v)));

/** Admin edits a provider's listing details (needed before verifying imported hospital doctors). */
export async function updateProviderAction(id: string, form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const p = await db.provider.findUnique({ where: { id } });
    if (!p) throw new Error('Provider not found.');
    const text = (k: string, max: number) => String(form.get(k) ?? '').trim().slice(0, max);
    const phone = normalisePhone(text('phone', 20));
    if (!isValidPkMobile(phone)) throw new Error('Enter a valid mobile number (03XXXXXXXXX).');
    const email = normaliseEmail(text('email', 254));
    if (email && !isValidEmail(email)) throw new Error('Enter a valid email address, or leave it empty.');
    const name = text('name', 80);
    if (name.length < 3) throw new Error('Enter the name.');
    const modes = form.getAll('modes').map(String).filter((m): m is ConsultMode => ['CLINIC', 'HOME', 'REMOTE'].includes(m));
    const areaCodes = form.getAll('areas').map(String);
    const areas = (await db.area.findMany({ where: { code: { in: areaCodes } } })).map(a => a.code);
    const workDays = [...new Set(form.getAll('workDays').map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    const startHour = int(form.get('startHour')) ?? p.startHour;
    const endHour = int(form.get('endHour')) ?? p.endHour;
    if (startHour < 0 || endHour > 24 || endHour <= startHour) throw new Error('The end time must be after the start time.');
    const slotMinutes = int(form.get('slotMinutes')) ?? p.slotMinutes;
    if (![15, 20, 30, 45, 60].includes(slotMinutes)) throw new Error('Choose a valid appointment length.');
    const fee = (k: string, mode: ConsultMode) => {
      const v = int(form.get(k));
      if (v !== null && (v < 0 || v > 100000)) throw new Error('Enter a fee between Rs 0 and Rs 100,000.');
      return modes.includes(mode) ? v : null;
    };
    const regNo = text('registrationNo', 40) || null;
    const regDate = text('registrationValidUntil', 10);
    if (regDate && !isDateString(regDate)) throw new Error('Enter a valid registration date.');
    const regUntil = regDate ? pktInstant(regDate, 23, 59) : null;
    // Compared by calendar day (PKT), so re-saving the form without touching the date never counts as a change.
    const regChanged = regNo !== p.registrationNo || (regDate || null) !== (p.registrationValidUntil ? pktDateOf(p.registrationValidUntil) : null);

    await db.provider.update({
      where: { id },
      data: {
        name, phone, email: email || null,
        specialty: text('specialty', 60) || null,
        qualifications: text('qualifications', 200),
        yearsExperience: Math.max(0, Math.min(70, int(form.get('yearsExperience')) ?? 0)),
        bio: text('bio', 400) || null,
        clinicAddress: text('clinicAddress', 160) || null,
        registrationNo: regNo, registrationValidUntil: regUntil,
        modes, areas, workDays, startHour, endHour, slotMinutes,
        feeClinic: fee('feeClinic', 'CLINIC'), feeHome: fee('feeHome', 'HOME'), feeRemote: fee('feeRemote', 'REMOTE'),
        timingsNote: text('timingsNote', 120) || null,
        // A changed registration must be checked again before the listing stays public.
        ...(regChanged && p.verification === 'VERIFIED' ? { verification: 'UNDER_REVIEW' as const, verifiedAt: null, verifiedBy: null } : {})
      }
    });
    await audit(actor, 'Provider details updated', 'Provider', id, `${name}${regChanged ? ' (registration changed)' : ''}`);
    revalidatePath('/admin', 'layout');
    revalidatePath('/doctors');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Switch a hospital's public partner listing on or off (after the agreement is signed). */
export async function setHospitalPartnerAction(id: string, partner: boolean): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const h = await db.hospital.update({ where: { id }, data: { partner, partnerSince: partner ? new Date() : null } });
    await audit(actor, partner ? 'Partner hospital listed' : 'Partner hospital hidden', 'Hospital', id, h.name);
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** One-click setup for a new database: pilot sectors, service switches, and the Saeed hospital roster. */
export async function setupDataAction(what: 'base' | 'saeed'): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    if (what === 'base') {
      await seedBase(db);
      await audit(actor, 'Pilot sectors set up', 'Setting', null, AREAS.join(', '));
    } else {
      const r = await importSaeed(db);
      await audit(actor, 'Hospital data imported', 'Hospital', null, `Saeed International Hospital: ${r.added} of ${r.total} doctors added, under review`);
    }
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Sends a test message to the admin's own number so they can confirm the SMS settings. */
export async function sendTestSmsAction(): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const to = reachPhone(actor);
    if (!to) throw new Error('Your account has no mobile number to text. Log in once with your mobile number to test SMS.');
    await sendSms(to, 'DOKTORUM: test message. Your SMS settings work.');
    await audit(actor, 'Test SMS sent', 'Setting', null, process.env.SMS_PROVIDER || 'console');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Public WhatsApp and helpline numbers shown across the site. Empty clears a number. */
export async function saveContactAction(form: FormData): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const changes: string[] = [];
    for (const key of ['whatsapp', 'helpline'] as const) {
      const raw = String(form.get(key) ?? '').trim();
      const value = raw ? normalisePhone(raw) : '';
      if (value && !isValidPkMobile(value)) throw new Error(`Enter the ${key === 'whatsapp' ? 'WhatsApp' : 'helpline'} number as a mobile number, e.g. 03001234567.`);
      // An empty value is stored too, so clearing a number overrides the built-in default.
      await db.textSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
      changes.push(`${key}: ${value || 'cleared'}`);
    }
    await audit(actor, 'Contact numbers updated', 'Setting', null, changes.join(', '));
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Sends a test email to the admin (or to the Gmail account itself) to confirm the email settings. */
export async function sendTestEmailAction(): Promise<Result> {
  try {
    const actor = await requireRole(['ADMIN']);
    const to = actor.email || process.env.EMAIL_USER;
    if (!to) throw new Error('Set EMAIL_USER in Vercel first.');
    await sendEmail(to, 'DOKTORUM test email', 'This is a test message. Your email settings work, so email login codes will arrive.');
    await audit(actor, 'Test email sent', 'Setting', null, to);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
