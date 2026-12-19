import { reachPhone } from '@/lib/auth';
import { NOTIFY_FIELDS } from '@/lib/notify';
import { db } from '@/lib/db';
import { advanceStatusAction, noShowAction } from '../actions';
import { ActionButton } from '@/components/client';
import { StatusBadge } from '@/components/ui';
import { bookingRef, fmtDate, fmtTime, fmtWindow, MODE_LABEL, nextStatus, STATUS_LABEL, TERMINAL, waLink } from '@/lib/rules';
import { confirmationMessage } from '@/lib/whatsapp';
import { AssignStaff } from '../Controls';
import { pageRole } from '../guard';

export default async function AdminBookings({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await pageRole(['ADMIN', 'DISPATCHER'], '/admin/bookings');
  const { show } = await searchParams;
  const all = show === 'all';
  const [bookings, staff] = await Promise.all([
    db.booking.findMany({
      where: { kind: { in: ['DOCTOR', 'NURSING'] }, ...(all ? {} : { status: { notIn: TERMINAL as never[] } }) },
      orderBy: { startsAt: 'asc' }, take: 200, include: { provider: true, assignedStaff: true, lines: true, user: { select: NOTIFY_FIELDS } }
    }),
    db.provider.findMany({ where: { verification: 'VERIFIED', type: { in: ['NURSE', 'LHV', 'CAREGIVER', 'PHYSIOTHERAPIST'] } }, orderBy: { name: 'asc' } })
  ]);
  return (
    <>
      <p className="meta"><a href={all ? '/admin/bookings' : '/admin/bookings?show=all'}>{all ? 'Show open bookings only' : 'Include closed bookings'}</a></p>
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Ref</th><th>Booking</th><th>When</th><th>Patient</th><th>Status</th><th>Staff</th><th>Action</th></tr></thead>
          <tbody>
            {bookings.length === 0 && <tr><td colSpan={7} className="meta">No bookings.</td></tr>}
            {bookings.map(b => {
              const ref = bookingRef(b.number);
              const nxt = nextStatus(b.kind, b.mode, b.status);
              const needsStaff = b.kind === 'NURSING' && (b.status === 'CONFIRMED' || b.status === 'ASSIGNED');
              return (
                <tr key={b.id}>
                  <td><a href={`/bookings/${ref}`}>{ref}</a></td>
                  <td>{b.kind === 'DOCTOR' ? `${b.mode ? MODE_LABEL[b.mode] : ''} · ${b.provider?.name}` : b.lines[0]?.label}{b.notes && <><br /><span className="meta">Note: {b.notes}</span></>}</td>
                  <td>{fmtDate(b.startsAt)}<br />{b.windowEnd ? fmtWindow(b.startsAt, b.windowEnd) : fmtTime(b.startsAt)}</td>
                  <td>{b.patientName}{b.area && <><br /><span className="meta">{b.area}, {b.address}</span></>}{!TERMINAL.includes(b.status) && reachPhone(b.user) && <><br /><a className="wa" href={waLink(reachPhone(b.user), confirmationMessage(b))} target="_blank" rel="noreferrer" title="Opens WhatsApp with a confirmation message">WhatsApp patient</a></>}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>{needsStaff ? <AssignStaff refId={ref} staff={staff.filter(s => !b.area || s.areas.includes(b.area))} current={b.assignedStaffId} /> : b.assignedStaff?.name ?? '—'}</td>
                  <td className="row">
                    {nxt && !(b.kind === 'NURSING' && !b.assignedStaffId) && <ActionButton run={advanceStatusAction.bind(null, ref)}>Mark {STATUS_LABEL[nxt].toLowerCase()}</ActionButton>}
                    {!TERMINAL.includes(b.status) && <ActionButton className="small ghost" run={noShowAction.bind(null, ref)} confirm={<>Mark {ref} as a no-show?</>}>No-show</ActionButton>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
