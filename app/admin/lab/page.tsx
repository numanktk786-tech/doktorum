import { reachPhone } from '@/lib/auth';
import { NOTIFY_FIELDS } from '@/lib/notify';
import { db } from '@/lib/db';
import { advanceStatusAction, approveReportAction } from '../actions';
import { ActionButton, ActionForm } from '@/components/client';
import { StatusBadge } from '@/components/ui';
import { bookingRef, fmtDate, fmtWindow, nextStatus, STATUS_LABEL, TERMINAL, waLink } from '@/lib/rules';
import { confirmationMessage } from '@/lib/whatsapp';
import { AssignStaff } from '../Controls';
import { pageRole } from '../guard';

export default async function AdminLab() {
  const user = await pageRole(['ADMIN', 'DISPATCHER'], '/admin/lab');
  const [bookings, staff] = await Promise.all([
    db.booking.findMany({ where: { kind: 'LAB', status: { notIn: ['DELIVERED', 'CANCELLED', 'NO_SHOW'] } }, orderBy: { startsAt: 'asc' }, take: 200, include: { lines: true, assignedStaff: true, user: { select: NOTIFY_FIELDS } } }),
    db.provider.findMany({ where: { verification: 'VERIFIED', type: { in: ['PHLEBOTOMIST', 'LAB_TECHNICIAN'] } }, orderBy: { name: 'asc' } })
  ]);
  return (
    <>
      <p className="meta">Each step is recorded with the time and the person who made it. A report is released only with the laboratory&apos;s authorised reviewer named.</p>
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Ref</th><th>Tests</th><th>Collection</th><th>Patient</th><th>Stage</th><th>Action</th></tr></thead>
          <tbody>
            {bookings.length === 0 && <tr><td colSpan={6} className="meta">No open lab bookings.</td></tr>}
            {bookings.map(b => {
              const ref = bookingRef(b.number);
              const nxt = nextStatus(b.kind, b.mode, b.status);
              return (
                <tr key={b.id}>
                  <td>{ref}</td>
                  <td>{b.lines.filter(l => l.catalogItemId).map(l => l.label).join(', ')}</td>
                  <td>{fmtDate(b.startsAt)}, {fmtWindow(b.startsAt, b.windowEnd)}<br /><span className="meta">{b.area}, {b.address}</span></td>
                  <td>{b.patientName}{!TERMINAL.includes(b.status) && reachPhone(b.user) && <><br /><a className="wa" href={waLink(reachPhone(b.user), confirmationMessage(b))} target="_blank" rel="noreferrer" title="Opens WhatsApp with a confirmation message">WhatsApp patient</a></>}</td>
                  <td><StatusBadge status={b.status} />{b.assignedStaff && <><br /><span className="meta">{b.assignedStaff.name}</span></>}</td>
                  <td>
                    {(b.status === 'CONFIRMED' || b.status === 'ASSIGNED') && <AssignStaff refId={ref} staff={staff.filter(s => !b.area || s.areas.includes(b.area))} current={b.assignedStaffId} />}
                    {nxt && b.status !== 'CONFIRMED' && <ActionButton run={advanceStatusAction.bind(null, ref)}>Mark {STATUS_LABEL[nxt].toLowerCase()}</ActionButton>}
                    {b.status === 'PROCESSING' && (user.role === 'ADMIN' ? (
                      <ActionForm action={approveReportAction} done="Report released.">
                        <input type="hidden" name="ref" value={ref} />
                        <div className="field"><label htmlFor={`rn-${ref}`}>Authorised reviewer</label><input id={`rn-${ref}`} name="reviewerName" required placeholder="Dr. …" /></div>
                        <div className="field"><label htmlFor={`rr-${ref}`}>Reviewer registration no.</label><input id={`rr-${ref}`} name="reviewerRegistration" required /></div>
                        <div className="field"><label htmlFor={`rs-${ref}`}>Findings</label><textarea id={`rs-${ref}`} name="summary" required /></div>
                        <label className="opt"><input type="checkbox" name="confirm" required /><span>The reviewer has checked these results and authorises release.</span></label>
                        <button type="submit" className="small">Approve and release</button>
                      </ActionForm>
                    ) : <span className="meta">Awaiting report approval by an admin</span>)}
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
