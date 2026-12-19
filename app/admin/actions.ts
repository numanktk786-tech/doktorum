'use server';

import { revalidatePath } from 'next/cache';
import type { BookingStatus, ProviderType, Role } from '@prisma/client';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { sendSms } from '@/lib/sms';
import { DEFAULTS, type SettingKey } from '@/lib/settings';
import { complaintRef, isValidPkMobile, nextStatus, normalisePhone, parseBookingRef, STATUS_LABEL, TERMINAL } from '@/lib/rules';
import type { Result } from '../actions';

const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' });

async function findBooking(ref: string) {
  const number = parseBookingRef(ref);
  const b = number ? await db.booking.findUnique({ where: { number }, include: { user: true } }) : null;
  if (!b) throw new Error('Booking not found.');
  return b;
}

async function smsQuietly(phone: string, text: string) {
  try {
    await sendSms(phone, text);
  } catch (e) {
    console.error('SMS failed', e);
  }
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
      data: { assignedStaffId: staff.id, status: 'ASSIGNED', events: { create: { status: 'ASSIGNED', actor: actor.name || actor.phone, note: staff.name } } }
    });
    await audit(actor, 'Staff assigned', 'Booking', ref, staff.name);
    await smsQuietly(b.user.phone, `DOKTORUM: ${staff.name} will visit for booking ${ref}.`);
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
    await db.bookingEvent.create({ data: { bookingId: b.id, status: next as BookingStatus, actor: actor.name || actor.phone } });
    await audit(actor, 'Status changed', 'Booking', ref, `${STATUS_LABEL[b.status]} → ${STATUS_LABEL[next]}`);
    if (['ON_THE_WAY', 'COMPLETED', 'DELIVERED'].includes(next)) await smsQuietly(b.user.phone, `DOKTORUM: booking ${ref} is now ${STATUS_LABEL[next].toLowerCase()}.`);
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
      db.booking.update({ where: { id: b.id }, data: { status: 'NO_SHOW', events: { create: { status: 'NO_SHOW', actor: actor.name || actor.phone } } } })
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
      db.report.create({ data: { bookingId: b.id, reviewerName, reviewerRegistration, summary, approvedBy: actor.name || actor.phone } }),
      db.booking.update({ where: { id: b.id }, data: { status: 'REPORT_READY', events: { create: { status: 'REPORT_READY', actor: actor.name || actor.phone, note: `Approved by ${reviewerName}` } } } })
    ]);
    await audit(actor, 'Report approved and released', 'Booking', ref, `Reviewer ${reviewerName} (${reviewerRegistration})`);
    await smsQuietly(b.user.phone, `DOKTORUM: your lab report for ${ref} is ready in your account.`);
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
    await smsQuietly(b.user.phone, `DOKTORUM: your refund of Rs ${b.refundAmount ?? 0} for ${ref} has been sent.`);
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
      const licensed = ['DOCTOR', 'NURSE', 'LHV'].includes(p.type);
      if (licensed && (!p.registrationNo || !p.registrationValidUntil)) throw new Error('A registration number and validity date are required.');
      if (p.registrationValidUntil && p.registrationValidUntil < new Date()) throw new Error('The registration has expired.');
      if (note.trim().length < 5) throw new Error('Record what you checked (for example the PM&DC lookup and documents seen).');
    }
    await db.provider.update({ where: { id }, data: { verification: decision, verifiedAt: new Date(), verifiedBy: actor.name || actor.phone, reviewNote: note.trim().slice(0, 500) || null } });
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
    await db.serviceSetting.upsert({ where: { kind }, update: { bookable, updatedBy: actor.name || actor.phone }, create: { kind, bookable, updatedBy: actor.name || actor.phone } });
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
    const phone = normalisePhone(String(form.get('phone') ?? ''));
    const role = String(form.get('role') ?? '') as Role;
    if (!isValidPkMobile(phone)) throw new Error('Enter a mobile number like 03001234567.');
    if (!['PATIENT', 'PROVIDER', 'DISPATCHER', 'FINANCE', 'ADMIN'].includes(role)) throw new Error('Choose a role.');
    if (phone === actor.phone && role !== 'ADMIN') throw new Error('You cannot remove your own admin role.');
    const u = await db.user.findUnique({ where: { phone } });
    if (!u) throw new Error('That person must log in once before a role can be given.');
    await db.user.update({ where: { phone }, data: { role } });
    await audit(actor, 'Role changed', 'User', u.id, `${phone} → ${role}`);
    revalidatePath('/admin', 'layout');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
