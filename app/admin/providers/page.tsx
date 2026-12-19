import Link from 'next/link';
import { db } from '@/lib/db';
import { StatusBadge } from '@/components/ui';
import { fmtDateTime, MODE_LABEL } from '@/lib/rules';
import { ReviewProvider } from '../Controls';
import { pageRole } from '../guard';

export default async function AdminProviders({ searchParams }: { searchParams: Promise<{ hospital?: string }> }) {
  await pageRole(['ADMIN'], '/admin/providers');
  const { hospital } = await searchParams;
  const [providers, hospitals] = await Promise.all([
    db.provider.findMany({ where: hospital ? { hospitalId: hospital } : {}, include: { hospital: { select: { name: true } } }, orderBy: [{ verification: 'asc' }, { createdAt: 'desc' }], take: 300 }),
    db.hospital.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })
  ]);
  const now = new Date();
  return (
    <>
      <p className="meta">Check each registration number with PM&amp;DC or the nursing council, see original documents, then verify. A doctor appears in public search only once verified with an unexpired registration.</p>
      {hospitals.length > 0 && (
        <form className="row" action="/admin/providers" style={{ marginBottom: 12 }}>
          <select name="hospital" aria-label="Hospital" defaultValue={hospital ?? ''} style={{ width: 'auto' }}>
            <option value="">All providers</option>
            {hospitals.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <button type="submit" className="small ghost">Filter</button>
        </form>
      )}
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Name</th><th>Type</th><th>Registration</th><th>Valid until</th><th>Coverage</th><th>Status</th><th>Review</th></tr></thead>
          <tbody>
            {providers.map(p => (
              <tr key={p.id}>
                <td><b>{p.name}</b>{p.hospital && <><br /><span className="badge">{p.hospital.name}</span></>}<br /><span className="meta">{p.phone}{p.cnic ? ` · CNIC ${p.cnic}` : ''}</span><br /><span className="meta">{p.qualifications}</span></td>
                <td>{p.type.toLowerCase().replace('_', ' ')}{p.specialty && <><br /><span className="meta">{p.specialty}</span></>}</td>
                <td>{p.registrationNo ?? '—'}</td>
                <td>{p.registrationValidUntil ? <>{p.registrationValidUntil.toISOString().slice(0, 10)}{p.registrationValidUntil < now && <><br /><span className="badge bad">Expired</span></>}</> : '—'}</td>
                <td>{p.areas.join(', ') || '—'}<br /><span className="meta">{p.modes.map(m => MODE_LABEL[m]).join(', ')}</span></td>
                <td><StatusBadge status={p.verification} />{p.verifiedAt && <><br /><span className="meta">{p.verifiedBy}, {fmtDateTime(p.verifiedAt)}</span></>}{p.reviewNote && <><br /><span className="meta">{p.reviewNote}</span></>}</td>
                <td><Link className="btn small ghost" href={`/admin/providers/${p.id}`}>Edit details</Link>{p.verification === 'UNDER_REVIEW' ? <div style={{ marginTop: 8 }}><ReviewProvider id={p.id} /></div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
