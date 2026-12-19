'use server';

import { revalidatePath } from 'next/cache';
import type { BookingStatus } from '@prisma/client';
import { db } from '@/lib/db';
import { getUser } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { sendSms } from '@/lib/sms';
import { myProvider } from '@/lib/provider';
import { addDays, bookingRef, isDateString, nextStatus, parseBookingRef, pktDateOf, pktInstant, STATUS_LABEL, TERMINAL } from '@/lib/rules';
import type { Result } from '../actions';

const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' });

async function me() {
  const user = await getUser();
  const r = await myProvider(user);
  if (!user || r.state !== 'ok') throw new Error('Your number is not linked to a verified DOKTORUM profile.');
  return { user, provider: r.provider };
}

/** A booking this provider is responsible for: their own consultation, or one they are assigned to. */
async function myBooking(ref: string, providerId: string) {
  const number = parseBookingRef(ref);
  const b = number ? await db.booking.findUnique({ where: { number }, include: { user: { select: { phone: true } } } }) : null;
  if (!b || (b.providerId !== providerId && b.assignedStaffId !== providerId)) throw new Error('Booking not found.');
  return b;
}

const sms = async (to: string, text: string) => { try { await sendSms(to, text); } catch (e) { console.error('SMS failed', e); } };

/** Steps the operations and lab teams handle themselves. */
const OFFICE_ONLY = ['ASSIGNED', 'RECEIVED_BY_LAB', 'PROCESSING', 'REPORT_READY', 'DELIVERED'];

export async function providerAdvanceAction(ref: string): Promise<Result> {
  try {
    const { user, provider } = await me();
    const b = await myBooking(ref, provider.id);
    const next = nextStatus(b.kind, b.mode, b.status);
    const ownVisit = b.kind === 'DOCTOR' && b.providerId === provider.id;
    if (!next || (OFFICE_ONLY.includes(next) && !(ownVisit && next === 'ASSIGNED'))) throw new Error('No further step is available here.');
    if (next === 'COMPLETED' && b.startsAt.getTime() - Date.now() > 30 * 60_000) throw new Error('You can mark this completed from 30 minutes before the appointment.');
    const moved = await db.booking.updateMany({ where: { id: b.id, status: b.status }, data: { status: next as BookingStatus } });
    if (!moved.count) throw new Error('This booking changed. Refresh and try again.');
    await db.bookingEvent.create({ data: { bookingId: b.id, status: next as BookingStatus, actor: provider.name } });
    await audit(user, 'Status changed by provider', 'Booking', bookingRef(b.number), `${STATUS_LABEL[b.status]} → ${STATUS_LABEL[next]}`);
    if (['ON_THE_WAY', 'COMPLETED'].includes(next)) await sms(b.user.phone, `DOKTORUM: booking ${bookingRef(b.number)} is now ${STATUS_LABEL[next].toLowerCase()}.`);
    revalidatePath('/provider');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function providerNoShowAction(ref: string): Promise<Result> {
  try {
    const { user, provider } = await me();
    const b = await myBooking(ref, provider.id);
    if (TERMINAL.includes(b.status)) throw new Error('This booking is already closed.');
    if (b.startsAt > new Date()) throw new Error('You can mark a no-show only after the appointment time.');
    await db.$transaction([
      db.slotClaim.deleteMany({ where: { bookingId: b.id } }),
      db.booking.update({ where: { id: b.id }, data: { status: 'NO_SHOW', events: { create: { status: 'NO_SHOW', actor: provider.name } } } })
    ]);
    await audit(user, 'Marked no-show by provider', 'Booking', bookingRef(b.number));
    revalidatePath('/provider');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addDayOffAction(form: FormData): Promise<Result> {
  try {
    const { user, provider } = await me();
    const date = String(form.get('date') ?? '');
    const today = pktDateOf(new Date());
    if (!isDateString(date) || date < today) throw new Error('Choose today or a later date.');
    if (date > addDays(today, 365)) throw new Error('Choose a date within the next year.');
    const clash = await db.booking.findMany({
      where: {
        OR: [{ providerId: provider.id }, { assignedStaffId: provider.id }],
        status: { notIn: ['COMPLETED', 'DELIVERED', 'CANCELLED', 'NO_SHOW'] },
        startsAt: { gte: pktInstant(date, 0), lt: pktInstant(addDays(date, 1), 0) }
      },
      select: { number: true }
    });
    if (clash.length) throw new Error(`You have ${clash.length === 1 ? 'a booking' : `${clash.length} bookings`} that day (${clash.map(c => bookingRef(c.number)).join(', ')}). Ask operations to move ${clash.length === 1 ? 'it' : 'them'} first.`);
    const daysOff = [...new Set([...provider.daysOff.filter(d => d >= today), date])].sort();
    await db.provider.update({ where: { id: provider.id }, data: { daysOff } });
    await audit(user, 'Day off added', 'Provider', provider.id, `${provider.name}: ${date}`);
    revalidatePath('/provider');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeDayOffAction(date: string): Promise<Result> {
  try {
    const { user, provider } = await me();
    await db.provider.update({ where: { id: provider.id }, data: { daysOff: provider.daysOff.filter(d => d !== date) } });
    await audit(user, 'Day off removed', 'Provider', provider.id, `${provider.name}: ${date}`);
    revalidatePath('/provider');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
