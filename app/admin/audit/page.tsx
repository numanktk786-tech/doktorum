import { db } from '@/lib/db';
import { fmtDateTime } from '@/lib/rules';
import { pageRole } from '../guard';

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageRole(['ADMIN'], '/admin/audit');
  const { q } = await searchParams;
  const term = q?.trim().slice(0, 60);
  const rows = await db.auditLog.findMany({
    where: term ? { OR: [{ action: { contains: term, mode: 'insensitive' } }, { entityId: { contains: term, mode: 'insensitive' } }, { actor: { contains: term, mode: 'insensitive' } }] } : {},
    orderBy: { at: 'desc' }, take: 300
  });
  return (
    <>
      <form className="inline" action="/admin/audit" style={{ marginBottom: 16 }}>
        <input name="q" defaultValue={term} aria-label="Search the audit log" placeholder="Search by action, reference or person" />
        <button type="submit" className="small">Search</button>
      </form>
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.id}><td>{fmtDateTime(r.at)}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.entity}{r.entityId ? ` ${r.entityId}` : ''}</td><td>{r.detail}</td></tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}
