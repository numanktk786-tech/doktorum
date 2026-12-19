import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireUser, STAFF_ROLES } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import {
  bookingRef, canPatientChange, cancellationFee, flowFor, fmtDate, fmtDateTime, fmtTime, fmtWindow, MODE_LABEL, parseBookingRef, PAY_LABEL, PAY_NOTE,
  pktDateOf, rs, STATUS_LABEL, fmtPhone, waLink
} from '@/lib/rules';
import { getContact } from '@/lib/contact';
import { PageHead, StatusBadge, Track } from '@/components/ui';
import { CancelControl, FeedbackControl, RescheduleControl } from './Controls';

export const metadata = { title: 'Booking' };
export const dynamic = 'force-dynamic';

export default async function BookingPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ new?: string }> }) {
  const { ref: rawRef } = await params;
  const { new: isNew } = await searchParams;
  const user = await requireUser(`/bookings/${rawRef}`);
  const number = parseBookingRef(rawRef);
  const b = number ? await db.booking.findUnique({ where: { number }, include: { lines: true, provider: true, assignedStaff: true, report: true, events: { orderBy: { createdAt: 'asc' } } } }) : null;
  // Patients see only their own bookings; staff may open any booking.
  if (!b || (b.userId !== user.id && !STAFF_ROLES.includes(user.role))) notFound();
  const own = b.userId === user.id;
  const ref = bookingRef(b.number);
  const cfg = await getSettings();
  const fee = cancellationFee(b.total, b.startsAt, new Date(), { freeHours: cfg.cancelFreeHours, latePercent: cfg.cancelLatePercent });
  const contact = await getContact();
  const title = b.kind === 'DOCTOR' ? `${b.mode ? MODE_LABEL[b.mode] : 'Consultation'} with ${b.provider?.name}` : b.kind === 'LAB' ? 'Home sample collection' : b.lines[0]?.label ?? 'Home nursing';
  return (
    <>
      <PageHead title={isNew ? 'Booking confirmed' : title} lead={isNew ? 'We have sent the details to your phone by SMS.' : `Reference ${ref}`} />
      <section className="band">
        <div className="wrap wizard">
          <div className="card">
            <div className="between"><StatusBadge status={b.status} /><span className="meta">Booked {fmtDateTime(b.createdAt)}</span></div>
            {isNew && <h2 style={{ marginTop: 8 }}>{title}</h2>}
            <p>
              Reference <b>{ref}</b><br />
              {fmtDate(b.startsAt)}, {b.windowEnd ? `arrival ${fmtWindow(b.startsAt, b.windowEnd)}` : fmtTime(b.startsAt)}<br />
              Patient: {b.patientName}
              {b.area && <><br />Sector {b.area}, {b.address}</>}
              {b.mode === 'CLINIC' && b.provider?.clinicAddress && <><br />{b.provider.clinicAddress}</>}
              {b.assignedStaff && <><br />Staff: {b.assignedStaff.name}</>}
            </p>
            <Track flow={flowFor(b.kind, b.mode)} status={b.status} />
            {b.report && (
              <div className="notice" style={{ marginTop: 12 }}>
                <b>Lab report</b> — released {fmtDateTime(b.report.releasedAt)}, approved by {b.report.reviewerName} ({b.report.reviewerRegistration}).
                <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{b.report.summary}</p>
              </div>
            )}
            {own && (
              <div className="actions" style={{ marginTop: 12 }}>
                {canPatientChange(b.status) && b.kind === 'DOCTOR' && b.provider && fee === 0 && <RescheduleControl refId={ref} providerId={b.provider.id} today={pktDateOf(new Date())} days={cfg.bookingDaysAhead} />}
                {canPatientChange(b.status) && <CancelControl refId={ref} fee={fee} />}
              </div>
            )}
            {own && ['COMPLETED', 'DELIVERED'].includes(b.status) && (b.rating ? <p className="meta">Your rating: {'★'.repeat(b.rating)}</p> : <FeedbackControl refId={ref} />)}
            <h3 style={{ marginTop: 24 }}>History</h3>
            <ul className="meta" style={{ paddingInlineStart: 18 }}>
              {b.events.map(e => <li key={e.id}>{fmtDateTime(e.createdAt)} — {STATUS_LABEL[e.status]}{e.note && !e.note.startsWith('Rescheduled from') ? ` (${e.note})` : e.note ? ' (rescheduled)' : ''}</li>)}
            </ul>
          </div>
          <aside className="card summary">
            <h3>Receipt</h3>
            <p className="meta">DOKTORUM · {ref}</p>
            <table className="lines"><tbody>
              {b.lines.map(l => <tr key={l.id}><td>{l.label}</td><td>{rs(l.amount)}</td></tr>)}
              {b.cancellationFee ? <tr><td>Cancellation charge</td><td>{rs(b.cancellationFee)}</td></tr> : null}
              {b.refundAmount ? <tr><td>Refund</td><td>−{rs(b.refundAmount)}</td></tr> : null}
              <tr className="total"><td>Total</td><td>{rs(b.total)}</td></tr>
            </tbody></table>
            <p className="meta">Payment: {PAY_LABEL[b.payMethod]} · <StatusBadge status={b.payStatus} /></p>
            {b.payStatus === 'PENDING' && b.status !== 'CANCELLED' && <p className="meta">{PAY_NOTE[b.payMethod]}</p>}
            {(contact.whatsapp || contact.helpline) && b.status !== 'CANCELLED' && (
              <div className="notice" style={{ marginTop: 12 }}>
                <b>Questions about this booking?</b>
                <div className="actions" style={{ marginTop: 8 }}>
                  {contact.whatsapp && <a className="btn small wa" style={{ background: '#1f8f4e' }} target="_blank" rel="noreferrer"
                    href={waLink(contact.whatsapp, `Assalam o Alaikum. I have a question about my DOKTORUM booking ${ref} on ${fmtDate(b.startsAt)} at ${fmtTime(b.startsAt)}.`)}>WhatsApp us</a>}
                  {contact.helpline && <a className="btn small ghost" href={`tel:${contact.helpline}`}>Call {fmtPhone(contact.helpline)}</a>}
                </div>
              </div>
            )}
            <div className="actions"><Link className="btn ghost small" href="/bookings">All bookings</Link><Link className="btn ghost small" href="/help">Report a problem</Link></div>
          </aside>
        </div>
      </section>
    </>
  );
}
