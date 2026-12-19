import Link from 'next/link';
import { db } from '@/lib/db';
import { bookableKinds, getSettings } from '@/lib/settings';
import { LAB_FLOW, rs, STATUS_LABEL } from '@/lib/rules';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Lab tests at home' };
export const dynamic = 'force-dynamic';

export default async function Labs() {
  const [tests, open, cfg] = await Promise.all([db.catalogItem.findMany({ where: { kind: 'LAB', active: true }, orderBy: { sortOrder: 'asc' } }), bookableKinds(), getSettings()]);
  return (
    <>
      <PageHead title="Lab tests at home" lead="A trained phlebotomist collects your sample at home, and you can follow it until the authorised report is ready." />
      <section className="band">
        <div className="wrap">
          {!open.LAB && <p className="notice warn">Home sample collection is not yet bookable.</p>}
          <div className="scroll">
            <table className="data stack">
              <thead><tr><th>Test</th><th>Preparation</th><th>Price</th><th></th></tr></thead>
              <tbody>
                {tests.map(x => (
                  <tr key={x.id}>
                    <td><b>{x.name}</b></td>
                    <td>{x.description}</td>
                    <td>{rs(x.price)}</td>
                    <td>{open.LAB && <Link className="btn small" href={`/book?kind=LAB&item=${x.id}`}>Book</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="meta" style={{ marginTop: 12 }}>A home collection fee of {rs(cfg.collectionFee)} applies once per visit.</p>
          <h2 style={{ marginTop: 40 }}>How your sample is tracked</h2>
          <ul className="track" style={{ gap: 8 }}>{LAB_FLOW.map(s => <li key={s} className="done" style={{ fontSize: 14, padding: '8px 12px' }}>{STATUS_LABEL[s]}</li>)}</ul>
          <p>Each step is recorded with the time and the person responsible. If a sample can&apos;t be tested, we arrange a free recollection.</p>
        </div>
      </section>
    </>
  );
}
