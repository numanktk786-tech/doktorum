import Link from 'next/link';
import { db } from '@/lib/db';
import { bookableKinds } from '@/lib/settings';
import { rs } from '@/lib/rules';
import { Icon, PageHead } from '@/components/ui';

export const metadata = { title: 'Home nursing' };
export const dynamic = 'force-dynamic';

export default async function Services() {
  const [items, open] = await Promise.all([db.catalogItem.findMany({ where: { kind: 'NURSING', active: true }, orderBy: { sortOrder: 'asc' } }), bookableKinds()]);
  return (
    <>
      <PageHead title="Home nursing" lead="Qualified nurses, LHVs and caregivers visit you at home. Prices are per visit unless stated." />
      <section className="band">
        <div className="wrap">
          {!open.NURSING && <p className="notice warn">Home nursing is not yet bookable while staffing and coverage are confirmed.</p>}
          <div className="cards">
            {items.map(n => (
              <article className="card" key={n.id}>
                <div className="icon">{Icon.nursing}</div>
                <h3>{n.name}</h3>
                <p className="meta">{n.description}</p>
                <div className="price">{rs(n.price)}</div>
                <div className="actions">{open.NURSING && <Link className="btn" href={`/book?kind=NURSING&item=${n.id}`}>Book this visit</Link>}</div>
              </article>
            ))}
          </div>
          {items.length === 0 && <p className="meta">Services will be listed here once they are confirmed.</p>}
          <p className="notice" style={{ marginTop: 24 }}>The nurse confirms your consent before care starts and records what was done. Their location is shared with our dispatch team only while they travel to you and during the visit.</p>
        </div>
      </section>
    </>
  );
}
