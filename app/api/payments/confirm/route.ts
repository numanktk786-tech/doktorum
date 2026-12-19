import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseBookingRef } from '@/lib/rules';

/**
 * Signed payment confirmation. The payment provider (or an adapter in front of it) POSTs JSON
 * { "ref": "DK-000123", "amount": 4300, "method": "JAZZCASH", "paymentRef": "T123" } with header
 * x-signature: hex HMAC-SHA256 of the raw body using PAYMENT_WEBHOOK_SECRET.
 * This is the only path, besides finance reconciliation, that can mark a booking as paid.
 */
export async function POST(req: Request) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || secret === 'change-me') return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const body = await req.text();
  const given = Buffer.from(req.headers.get('x-signature') ?? '', 'hex');
  const expected = createHmac('sha256', secret).update(body).digest();
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return NextResponse.json({ error: 'Bad signature' }, { status: 401 });

  let msg: { ref?: string; amount?: number; method?: string; paymentRef?: string };
  try {
    msg = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Bad JSON' }, { status: 400 });
  }
  const number = parseBookingRef(String(msg.ref ?? ''));
  const b = number ? await db.booking.findUnique({ where: { number } }) : null;
  if (!b) return NextResponse.json({ error: 'Unknown booking' }, { status: 404 });
  if (b.payStatus === 'PAID') return NextResponse.json({ ok: true, alreadyPaid: true });
  if (b.payStatus !== 'PENDING' || b.status === 'CANCELLED') return NextResponse.json({ error: 'Booking is not awaiting payment' }, { status: 409 });
  if (msg.amount !== b.total) return NextResponse.json({ error: 'Amount does not match the invoice' }, { status: 422 });
  if (msg.method && msg.method !== b.payMethod) return NextResponse.json({ error: 'Payment method does not match' }, { status: 422 });

  const updated = await db.booking.updateMany({
    where: { id: b.id, payStatus: 'PENDING' },
    data: { payStatus: 'PAID', paymentRef: String(msg.paymentRef ?? '').slice(0, 80) || null }
  });
  if (updated.count) {
    await db.auditLog.create({ data: { actor: 'Payment webhook', action: 'Payment confirmed', entity: 'Booking', entityId: msg.ref, detail: `Rs ${b.total} via ${b.payMethod}, ref ${msg.paymentRef ?? '—'}` } });
  }
  return NextResponse.json({ ok: true });
}
