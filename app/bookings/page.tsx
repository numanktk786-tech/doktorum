import Link from 'next/link';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { bookingRef, flowFor, fmtDate, fmtTime, fmtWindow, PAY_LABEL, rs } from '@/lib/rules';
import { Icon, PageHead, StatusBadge, Track } from '@/components/ui';

export const metadata = { title: 'My bookings' };
export const dynamic = 'force-dynamic';

export default async function Bookings() {
  const user = await requireUser('/bookings');
  const bookings = await db.booking.findMany({ where: { userId: user.id }, orderBy: { startsAt: 'desc' }, include: { provider: true, assignedStaff: true } });
  return (
    <>
      <PageHead title="My bookings" lead={`Logged in as ${user.name || user.phone}.`} />
      <section className="band">
        <div className="wrap">
          <div className="between" style={{ marginBottom: 16 }}>
            <h2 style={{ margin: 0 }}>Bookings</h2>
            <Link className="btn" href="/book">New booking</Link>
          </div>
          {bookings.length === 0 && <div className="empty">{Icon.empty}<p>No bookings yet.</p><Link className="btn" href="/book">Book a visit</Link></div>}
          <div style={{ display: 'grid', gap: 16 }}>
            {bookings.map(b => {
              const ref = bookingRef(b.number);
              return (
                <article className="card" key={b.id}>
                  <div className="between">
                    <h3 style={{ margin: 0 }}><Link href={`/bookings/${ref}`}>{b.kind === 'DOCTOR' ? `${b.provider?.name}` : b.kind === 'LAB' ? 'Home sample collection' : 'Home nursing'}</Link></h3>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="meta">{ref} · {fmtDate(b.startsAt)}, {b.windowEnd ? fmtWindow(b.startsAt, b.windowEnd) : fmtTime(b.startsAt)} · {b.patientName}{b.assignedStaff ? ` · ${b.assignedStaff.name}` : ''}</div>
                  <Track flow={flowFor(b.kind, b.mode)} status={b.status} />
                  <div className="meta">Total {rs(b.total)} · {PAY_LABEL[b.payMethod]} · <StatusBadge status={b.payStatus} /></div>
                  <div className="actions"><Link className="btn small ghost" href={`/bookings/${ref}`}>Details and receipt</Link></div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
