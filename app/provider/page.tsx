import Link from 'next/link';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { myProvider } from '@/lib/provider';
import { addDays, bookingRef, fmtDate, fmtWindow, MODE_LABEL, nextStatus, pktDateOf, pktInstant, rs, STATUS_LABEL, TERMINAL, type Mode } from '@/lib/rules';
import { ActionButton, ActionForm } from '@/components/client';
import { PageHead, StatusBadge } from '@/components/ui';
import { addDayOffAction, providerAdvanceAction, providerNoShowAction, removeDayOffAction } from './actions';

export const metadata = { title: 'My appointments' };
export const dynamic = 'force-dynamic';

const KIND = { DOCTOR: 'Consultation', NURSING: 'Home nursing', LAB: 'Sample collection' } as const;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const OFFICE_ONLY = ['ASSIGNED', 'RECEIVED_BY_LAB', 'PROCESSING', 'REPORT_READY', 'DELIVERED'];
const hour = (h: number) => `${((h + 11) % 12) + 1}${h < 12 || h === 24 ? ' am' : ' pm'}`;

export default async function ProviderDashboard() {
  const user = await requireUser('/provider');
  const r = await myProvider(user);
  if (r.state !== 'ok') {
    return (
      <>
        <PageHead title="My appointments" />
        <section className="band"><div className="wrap">
          <p className="notice warn">
            {r.state === 'shared'
              ? 'This mobile number is shared by more than one profile, for example a hospital helpline. For patient privacy, ask the DOKTORUM team to put your own mobile number on your profile, then log in with it.'
              : 'This number is not linked to a verified DOKTORUM profile. If you have applied, we will contact you once your documents are checked.'}
          </p>
          <p><Link href="/join">Apply as a provider</Link> · <Link href="/help">Contact support</Link></p>
        </div></section>
      </>
    );
  }
  const p = r.provider;
  const now = new Date();
  const today = pktDateOf(now);
  const bookings = await db.booking.findMany({
    where: {
      OR: [{ providerId: p.id }, { assignedStaffId: p.id }],
      // Everything from the last week that is still open, and the next two weeks.
      startsAt: { gte: pktInstant(addDays(today, -7), 0), lt: pktInstant(addDays(today, 15), 0) }
    },
    include: { user: { select: { phone: true } } },
    orderBy: { startsAt: 'asc' }
  });
  const open = (s: string) => !TERMINAL.includes(s);
  const overdue = bookings.filter(b => pktDateOf(b.startsAt) < today && open(b.status));
  const todays = bookings.filter(b => pktDateOf(b.startsAt) === today);
  const upcoming = bookings.filter(b => pktDateOf(b.startsAt) > today && open(b.status));
  const daysOff = p.daysOff.filter(d => d >= today);

  const Row = ({ b }: { b: (typeof bookings)[number] }) => {
    const ref = bookingRef(b.number);
    const next = nextStatus(b.kind, b.mode, b.status);
    const ownVisit = b.kind === 'DOCTOR' && b.providerId === p.id;
    const canAdvance = next && (!OFFICE_ONLY.includes(next) || (ownVisit && next === 'ASSIGNED')) && !(next === 'COMPLETED' && b.startsAt.getTime() - now.getTime() > 30 * 60_000);
    const atHome = b.kind !== 'DOCTOR' || b.mode === 'HOME';
    const remote = b.mode === 'REMOTE';
    return (
      <tr>
        <td><b>{fmtWindow(b.startsAt, b.windowEnd)}</b><br /><span className="meta">{fmtDate(b.startsAt)}</span></td>
        <td><b>{b.patientName}</b><br /><span className="meta">{ref} · {b.kind === 'DOCTOR' && b.mode ? MODE_LABEL[b.mode as Mode] : KIND[b.kind]}</span>
          {(atHome || remote) && open(b.status) && <><br /><a href={`tel:${b.user.phone}`}>{b.user.phone}</a></>}</td>
        <td>{atHome ? <>{b.area}{b.address && <><br /><span className="meta">{b.address}</span></>}</> : <span className="meta">{remote ? 'By phone' : 'At the clinic'}</span>}
          {b.notes && <><br /><span className="meta">Note: {b.notes}</span></>}</td>
        <td><StatusBadge status={b.status} /></td>
        <td>
          {open(b.status) && (
            <span className="row">
              {canAdvance && <ActionButton run={providerAdvanceAction.bind(null, ref)} className="small">{next === 'COMPLETED' ? 'Mark seen' : next === 'ASSIGNED' ? 'Accept visit' : `Mark ${STATUS_LABEL[next!].toLowerCase()}`}</ActionButton>}
              {b.startsAt <= now && <ActionButton run={providerNoShowAction.bind(null, ref)} className="small ghost" confirm={<>Mark {b.patientName} ({ref}) as a no-show?</>}>No-show</ActionButton>}
            </span>
          )}
        </td>
      </tr>
    );
  };
  const Table = ({ rows, empty }: { rows: typeof bookings; empty: string }) => (
    <div className="scroll">
      <table className="data stack">
        <thead><tr><th>Time</th><th>Patient</th><th>Where</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={5} className="meta">{empty}</td></tr>}
          {rows.map(b => <Row key={b.id} b={b} />)}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageHead title="My appointments" lead={`${p.name}${p.specialty ? ` · ${p.specialty}` : ''}`} />
      <section className="band">
        <div className="wrap" style={{ display: 'grid', gap: 28 }}>
          {overdue.length > 0 && (
            <div>
              <h2>Still open from earlier</h2>
              <p className="meta">Mark these seen or no-show so the patient’s record and payments are correct.</p>
              <Table rows={overdue} empty="" />
            </div>
          )}
          <div>
            <h2>Today, {fmtDate(now)}</h2>
            {daysOff.includes(today) && <p className="notice">You are marked as off today.</p>}
            <Table rows={todays} empty="No appointments today." />
          </div>
          <div>
            <h2>Next two weeks</h2>
            <Table rows={upcoming} empty="No upcoming appointments." />
          </div>

          <div className="grid2" style={{ gap: 20 }}>
            <div className="card">
              <h3>Days off</h3>
              <p className="meta">Patients can’t book you on these dates. If you already have bookings that day, ask operations to move them first.</p>
              <ActionForm action={addDayOffAction} className="row" done="Day off added.">
                <input type="date" name="date" aria-label="Date" min={today} required style={{ width: 'auto' }} />
                <button type="submit" className="small">Add day off</button>
              </ActionForm>
              {daysOff.length > 0 && (
                <ul style={{ marginTop: 12 }}>
                  {daysOff.map(d => (
                    <li key={d} className="row between" style={{ marginBottom: 6 }}>
                      <span>{fmtDate(pktInstant(d, 12))}</span>
                      <ActionButton run={removeDayOffAction.bind(null, d)} className="small ghost">Remove</ActionButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="card">
              <h3>Your listing</h3>
              <p className="meta" style={{ marginBottom: 8 }}>To change these details, contact the DOKTORUM team.</p>
              <p>{p.workDays.length ? p.workDays.map(d => DAYS[d]).join(', ') : 'No working days set'}, {hour(p.startHour)} – {hour(p.endHour)}</p>
              {p.type === 'DOCTOR' && <p>{p.modes.map(m => `${MODE_LABEL[m as Mode]} ${rs((m === 'CLINIC' ? p.feeClinic : m === 'HOME' ? p.feeHome : p.feeRemote) ?? 0)}`).join(' · ')}</p>}
              {p.areas.length > 0 && <p className="meta">Home visits: {p.areas.join(', ')}</p>}
              {p.registrationValidUntil && <p className="meta">Registration {p.registrationNo}, valid until {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' }).format(p.registrationValidUntil)}</p>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
