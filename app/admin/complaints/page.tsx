import { db } from '@/lib/db';
import { StatusBadge } from '@/components/ui';
import { complaintRef, fmtDateTime } from '@/lib/rules';
import { ComplaintControls } from '../Controls';
import { pageRole } from '../guard';

export default async function AdminComplaints() {
  await pageRole(['ADMIN', 'DISPATCHER'], '/admin/complaints');
  const rows = await db.complaint.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 300 });
  return (
    <div className="scroll">
      <table className="data stack">
        <thead><tr><th>Ticket</th><th>Type</th><th>Details</th><th>Contact</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={6} className="meta">No complaints.</td></tr>}
          {rows.map(c => (
            <tr key={c.id}>
              <td>{complaintRef(c.number)}<br /><span className="meta">{fmtDateTime(c.createdAt)}</span></td>
              <td>{c.type}{c.bookingRef && <><br /><span className="meta">{c.bookingRef}</span></>}</td>
              <td style={{ whiteSpace: 'pre-wrap' }}>{c.text}{c.resolution && <><br /><span className="meta">Resolution: {c.resolution}</span></>}</td>
              <td>{c.contact ?? '—'}</td>
              <td><StatusBadge status={c.status} />{c.assignee && <><br /><span className="meta">{c.assignee}</span></>}</td>
              <td><ComplaintControls id={c.id} status={c.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
