import Link from 'next/link';
import { db } from '@/lib/db';
import { getDict } from '@/lib/i18n';
import { bookableKinds, getSettings } from '@/lib/settings';
import { rs } from '@/lib/rules';
import { partnerHospitals } from '@/lib/queries';
import { HeroArt } from '@/components/HeroArt';
import { Icon } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [t, areas, open, cfg, minNursing, minDoctor, partners] = await Promise.all([
    getDict(),
    db.area.findMany({ where: { active: true }, orderBy: { code: 'asc' } }),
    bookableKinds(),
    getSettings(),
    db.catalogItem.aggregate({ where: { kind: 'NURSING', active: true }, _min: { price: true } }),
    db.provider.aggregate({ where: { type: 'DOCTOR', verification: 'VERIFIED' }, _min: { feeRemote: true, feeClinic: true } }),
    partnerHospitals()
  ]);
  const docFrom = [minDoctor._min.feeRemote, minDoctor._min.feeClinic].filter((v): v is number => !!v);
  const services = [
    { kind: 'DOCTOR' as const, icon: Icon.doctor, title: t.sDoctor, body: 'Clinic, home or phone consultations with doctors whose PM&DC registration we have checked.', price: docFrom.length ? 'From ' + rs(Math.min(...docFrom)) : '', href: '/doctors' },
    { kind: 'NURSING' as const, icon: Icon.nursing, title: t.sNursing, body: 'Injections, wound care, post-operative visits and elderly care by qualified nurses and LHVs.', price: minNursing._min.price ? 'From ' + rs(minNursing._min.price) : '', href: '/services' },
    { kind: 'LAB' as const, icon: Icon.lab, title: t.sLab, body: "A phlebotomist collects your sample at home. Reports are released only after the lab's reviewer approves them.", price: `Collection ${rs(cfg.collectionFee)} + tests`, href: '/labs' }
  ];
  return (
    <>
      <section className="hero band">
        <div className="wrap">
          <div>
            <h1>{t.heroTitle}</h1>
            <p className="lead">{t.heroLead}</p>
            <div className="cta">
              <Link className="btn" href="/book">{t.bookNow}</Link>
              <Link className="btn ghost" href="/doctors">{t.findDoctor}</Link>
            </div>
            <form className="quick" action="/book">
              <div>
                <label htmlFor="qKind">Service</label>
                <select id="qKind" name="kind">
                  <option value="DOCTOR">{t.sDoctor}</option>
                  <option value="NURSING">{t.sNursing}</option>
                  <option value="LAB">{t.sLab}</option>
                </select>
              </div>
              <div>
                <label htmlFor="qArea">Your sector</label>
                <select id="qArea" name="area">{areas.map(a => <option key={a.code}>{a.code}</option>)}</select>
              </div>
              <button type="submit">Search</button>
            </form>
            <p className="hero-note" style={{ marginTop: 14 }}>Pilot coverage: {areas.map(a => a.code).join(', ')}.</p>
          </div>
          <HeroArt />
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Services</h2>
          <div className="cards">
            {services.map(s => (
              <article className="card" key={s.kind}>
                <div className="icon">{s.icon}</div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                {s.price && <div className="price">{s.price}</div>}
                <div className="actions">
                  {open[s.kind] ? <Link className="btn" href={`/book?kind=${s.kind}`}>Book</Link> : <span className="badge warn">Not yet bookable</span>}
                  <Link className="btn ghost" href={s.href}>Details</Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {partners.length > 0 && (
        <section className="band pale">
          <div className="wrap">
            <h2>Partner hospitals</h2>
            <div className="cards">
              {partners.map(h => (
                <Link key={h.slug} href={`/hospitals/${h.slug}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <span className="badge ok">Partner hospital</span>
                  <h3 style={{ marginTop: 10 }}>{h.name}</h3>
                  {h.tagline && <p className="meta">{h.tagline}</p>}
                  <p className="meta">{h.branches.map(b => b.split(':')[0]).join(' · ')}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="band deepband">
        <div className="wrap">
          <h2>{t.how}</h2>
          <ol className="steps">
            <li><b>Choose a service</b><span>Doctor, nurse or lab test, in your sector.</span></li>
            <li><b>Pick a time</b><span>Only open slots are shown; your slot is held when you confirm.</span></li>
            <li><b>Check the full fee</b><span>Every charge is listed before you confirm.</span></li>
            <li><b>Get updates</b><span>SMS updates as your visit is assigned and completed.</span></li>
            <li><b>Receipt and records</b><span>Receipts and released reports in your account.</span></li>
          </ol>
        </div>
      </section>

      <section className="band pale">
        <div className="wrap">
          <h2>What we check before you book</h2>
          <div className="figs">
            <div><b>Doctor registration</b>Every listed doctor&apos;s PM&amp;DC registration and its expiry date are checked by our team before the listing goes live.</div>
            <div><b>Nurse and staff credentials</b>Qualifications and, where applicable, nursing council registration are checked before staff accept home visits.</div>
            <div><b>Lab reports</b>A report reaches you only after the laboratory&apos;s authorised reviewer signs it off.</div>
            <div><b>Your consent</b>You choose who can see your records, and you can withdraw access at any time.</div>
          </div>
        </div>
      </section>
    </>
  );
}
