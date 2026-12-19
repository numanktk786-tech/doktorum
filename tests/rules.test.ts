import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, cancellationFee, doctorLines, isValidPkMobile, isValidSlot, labLines, nextStatus, normalisePhone, parseBookingRef,
  bookingRef, pktDateOf, pktInstant, pktWeekday, refundAfterCancel, slotsForDate, sum
} from '../lib/rules';

const sched = { workDays: [1, 2, 3, 4, 5], startHour: 17, endHour: 19, slotMinutes: 30 };
const cfg = { homeSurcharge: 800, collectionFee: 500 };

test('PKT dates: 2026-12-21 is a Monday and midnight PKT is 19:00 UTC the day before', () => {
  assert.equal(pktWeekday('2026-12-21'), 1);
  assert.equal(pktInstant('2026-12-21', 0).toISOString(), '2026-12-20T19:00:00.000Z');
  assert.equal(pktDateOf(new Date('2026-12-20T19:30:00Z')), '2026-12-21');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('slots respect working days, hours, lead time and taken slots', () => {
  const now = new Date('2026-12-21T06:00:00Z'); // 11:00 PKT Monday
  const s = slotsForDate(sched, '2026-12-21', now, new Set([pktInstant('2026-12-21', 17, 30).getTime()]));
  assert.deepEqual(s.map(x => [x.startsAt.toISOString(), x.taken]), [
    ['2026-12-21T12:00:00.000Z', false], ['2026-12-21T12:30:00.000Z', true], ['2026-12-21T13:00:00.000Z', false], ['2026-12-21T13:30:00.000Z', false]
  ]);
  assert.equal(slotsForDate(sched, '2026-12-20', now, new Set()).length, 0, 'Sunday is not a working day');
  const late = new Date('2026-12-21T12:45:00Z'); // 17:45 PKT: 18:00 and 18:30 are inside the 60-minute lead time
  assert.deepEqual(slotsForDate(sched, '2026-12-21', late, new Set()), []);
});

test('isValidSlot rejects off-grid and out-of-hours times', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  assert.ok(isValidSlot(sched, pktInstant('2026-12-21', 18, 0), now));
  assert.ok(!isValidSlot(sched, pktInstant('2026-12-21', 18, 10), now));
  assert.ok(!isValidSlot(sched, pktInstant('2026-12-21', 19, 0), now));
  assert.ok(!isValidSlot(sched, pktInstant('2026-12-20', 18, 0), now));
});

test('pricing is computed from configuration', () => {
  const doc = { feeClinic: 2000, feeHome: 3500, feeRemote: null };
  assert.equal(sum(doctorLines(doc, 'HOME', cfg)), 4300);
  assert.equal(sum(doctorLines(doc, 'CLINIC', cfg)), 2000);
  assert.throws(() => doctorLines(doc, 'REMOTE', cfg));
  assert.equal(sum(labLines([{ id: 'a', name: 'CBC', price: 1200 }, { id: 'b', name: 'TSH', price: 1900 }], cfg)), 3600);
  assert.throws(() => labLines([], cfg));
});

test('cancellation: free before the window, percentage after, refund only when paid', () => {
  const starts = new Date('2026-12-21T12:00:00Z');
  const p = { freeHours: 4, latePercent: 30 };
  assert.equal(cancellationFee(4300, starts, new Date('2026-12-21T07:00:00Z'), p), 0);
  assert.equal(cancellationFee(4300, starts, new Date('2026-12-21T09:00:00Z'), p), 1290);
  assert.equal(refundAfterCancel(4300, 1290, true), 3010);
  assert.equal(refundAfterCancel(4300, 1290, false), 0);
});

test('status flow: report release cannot be skipped by "advance"', () => {
  assert.equal(nextStatus('LAB', null, 'RECEIVED_BY_LAB'), 'PROCESSING');
  assert.equal(nextStatus('LAB', null, 'PROCESSING'), null);
  assert.equal(nextStatus('LAB', null, 'REPORT_READY'), 'DELIVERED');
  assert.equal(nextStatus('DOCTOR', 'CLINIC', 'CONFIRMED'), 'COMPLETED');
  assert.equal(nextStatus('DOCTOR', 'HOME', 'CONFIRMED'), 'ASSIGNED');
  assert.equal(nextStatus('NURSING', null, 'COMPLETED'), null);
  assert.equal(nextStatus('NURSING', null, 'CANCELLED'), null);
});

test('phone numbers and references', () => {
  assert.equal(normalisePhone('+92 300 1234567'), '03001234567');
  assert.ok(isValidPkMobile('03001234567'));
  assert.ok(!isValidPkMobile('0300123456'));
  assert.equal(bookingRef(42), 'DK-000042');
  assert.equal(parseBookingRef('dk-000042'), 42);
  assert.equal(parseBookingRef('42'), null);
});

test('days off remove every slot on that date only', async () => {
  const { slotsForDate, isValidSlot, pktInstant } = await import('../lib/rules');
  const s = { workDays: [0, 1, 2, 3, 4, 5, 6], startHour: 17, endHour: 19, slotMinutes: 30, daysOff: ['2030-03-05'] };
  const now = pktInstant('2030-03-01', 9);
  assert.deepEqual(slotsForDate(s, '2030-03-05', now, new Set()), []);
  assert.equal(slotsForDate(s, '2030-03-06', now, new Set()).length, 4);
  assert.equal(isValidSlot(s, pktInstant('2030-03-05', 17), now), false);
  assert.equal(isValidSlot(s, pktInstant('2030-03-06', 17), now), true);
});

test('WhatsApp links use the international number and encode the message', async () => {
  const { waLink, fmtPhone } = await import('../lib/rules');
  assert.equal(waLink('03001234567'), 'https://wa.me/923001234567');
  assert.equal(waLink('03001234567', 'Booking DK-000001 & time'), 'https://wa.me/923001234567?text=Booking%20DK-000001%20%26%20time');
  assert.equal(fmtPhone('03001234567'), '0300 1234567');
});
