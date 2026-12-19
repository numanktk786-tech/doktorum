import { db } from '@/lib/db';
import { StatusBadge } from '@/components/ui';
import { fmtDateTime, MODE_LABEL } from '@/lib/rules';
import { ReviewProvider } from '../Controls';
import { pageRole } from '../guard';

export default async function AdminProviders() {
  await pageRole(['ADMIN'], '/admin/providers');
  const providers = await db.provider.findMany({ orderBy: [{ verification: 'asc' }, { createdAt: 'desc' }], take: 300 });
  const now = new Date();
  return (
    <>
      <p className="meta">Check each registration number with PM&amp;DC or the nursing council, see original documents, then verify. A doctor appears in public search only once verified with an unexpired registration.</p>
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Name</th><th>Type</th><th>Registration</th><th>Valid until</th><th>Coverage</th><th>Status</th><th>Review</th></tr></thead>
          <tbody>
            {providers.map(p => (
              <tr key={p.id}>
                <td><b>{p.name}</b><br /><span className="meta">{p.phone}{p.cnic ? ` · CNIC ${p.cnic}` : ''}</span><br /><span className="meta">{p.qualifications}</span></td>
                <td>{p.type.toLowerCase().replace('_', ' ')}{p.specialty && <><br /><span className="meta">{p.specialty}</span></>}</td>
                <td>{p.registrationNo ?? '—'}</td>
                <td>{p.registrationValidUntil ? <>{p.registrationValidUntil.toISOString().slice(0, 10)}{p.registrationValidUntil < now && <><br /><span className="badge bad">Expired</span></>}</> : '—'}</td>
                <td>{p.areas.join(', ') || '—'}<br /><span className="meta">{p.modes.map(m => MODE_LABEL[m]).join(', ')}</span></td>
                <td><StatusBadge status={p.verification} />{p.verifiedAt && <><br /><span className="meta">{p.verifiedBy}, {fmtDateTime(p.verifiedAt)}</span></>}{p.reviewNote && <><br /><span className="meta">{p.reviewNote}</span></>}</td>
                <td>{p.verification === 'UNDER_REVIEW' ? <ReviewProvider id={p.id} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
