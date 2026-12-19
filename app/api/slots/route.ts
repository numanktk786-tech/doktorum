import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { addDays, isDateString, pktDateOf, pktInstant, slotsForDate } from '@/lib/rules';

export const dynamic = 'force-dynamic';

/** GET /api/slots?providerId=…&date=YYYY-MM-DD → open and taken slots for one verified doctor. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const providerId = url.searchParams.get('providerId') ?? '';
  const date = url.searchParams.get('date') ?? '';
  if (!isDateString(date)) return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
  const now = new Date();
  const p = await db.provider.findFirst({
    where: { id: providerId, type: 'DOCTOR', verification: 'VERIFIED', registrationValidUntil: { gt: now } }
  });
  if (!p) return NextResponse.json({ error: 'Doctor not found' }, { status: 404 });
  const { bookingDaysAhead } = await getSettings();
  if (date > addDays(pktDateOf(now), bookingDaysAhead)) return NextResponse.json({ slots: [] });
  const claims = await db.slotClaim.findMany({
    where: { providerId: p.id, startsAt: { gte: pktInstant(date, 0), lt: pktInstant(addDays(date, 1), 0) } },
    select: { startsAt: true }
  });
  const taken = new Set(claims.map(c => c.startsAt.getTime()));
  const slots = slotsForDate(p, date, now, taken).map(s => ({ startsAt: s.startsAt.toISOString(), taken: s.taken }));
  return NextResponse.json({ slots }, { headers: { 'cache-control': 'no-store' } });
}
