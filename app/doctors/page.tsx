import Link from 'next/link';
import type { ConsultMode } from '@prisma/client';
import { db } from '@/lib/db';
import { bookableKinds, getSettings } from '@/lib/settings';
import { nextFreeSlots, partnerHospitals, publicDoctors, SPECIALTIES } from '@/lib/queries';
import { feeFor, fmtDate, fmtTime, MODE_LABEL, rs, type Mode } from '@/lib/rules';
import { Icon, PageHead } from '@/components/ui';

export const metadata = { title: 'Find a doctor' };
export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | undefined>>;

export default async function Doctors({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const mode = (['CLINIC', 'HOME', 'REMOTE'] as const).find(m => m === sp.mode) as ConsultMode | undefined;
  const f = { q: sp.q?.trim().slice(0, 60) || undefined, specialty: sp.specialty || undefined, area: sp.area || undefined, mode, hospital: sp.hospital || undefined };
  const [docs, areas, open, cfg, hospitals] = await Promise.all([publicDoctors(f), db.area.findMany({ where: { active: true }, orderBy: { code: 'asc' } }), bookableKinds(), getSettings(), partnerHospitals()]);
  const next = await nextFreeSlots(docs, cfg.bookingDaysAhead);
  return (
    <>
      <PageHead title="Find a doctor" lead="Verified doctors serving our Islamabad pilot sectors. Fees are shown before you book." />
      <section className="band">
        <div className="wrap">
          <form className="filters" action="/doctors">
            <div><label htmlFor="q">Name</label><input id="q" name="q" defaultValue={f.q} placeholder="Search by name" /></div>
            <div><label htmlFor="specialty">Specialty</label>
              <select id="specialty" name="specialty" defaultValue={f.specialty ?? ''}><option value="">All specialties</option>{SPECIALTIES.map(s => <option key={s}>{s}</option>)}</select></div>
            <div><label htmlFor="area">Sector</label>
              <select id="area" name="area" defaultValue={f.area ?? ''}><option value="">All sectors</option>{areas.map(a => <option key={a.code}>{a.code}</option>)}</select></div>
            <div><label htmlFor="mode">Consultation</label>
              <select id="mode" name="mode" defaultValue={f.mode ?? ''}><option value="">Any type</option>{Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            {hospitals.length > 0 && (
              <div><label htmlFor="hospital">Hospital</label>
                <select id="hospital" name="hospital" defaultValue={f.hospital ?? ''}><option value="">Any hospital</option>{hospitals.map(h => <option key={h.slug} value={h.slug}>{h.name}</option>)}</select></div>
            )}
            <div><button type="submit" style={{ width: '100%' }}>Search</button></div>
          </form>
          {!open.DOCTOR && <p className="notice warn">Doctor bookings are paused while services are being confirmed.</p>}
          <p className="meta"><b>{docs.length}</b> doctor{docs.length === 1 ? '' : 's'} found</p>
          <div style={{ display: 'grid', gap: 16 }}>
            {docs.length === 0 && <div className="empty">{Icon.empty}<p>No doctors match these filters. Try another sector or consultation type.</p></div>}
            {docs.map(d => {
              const nf = next.get(d.id);
              const initials = d.name.replace(/^(Prof\.\s*)?Dr\.?\s*/, '').split(' ').map(w => w[0]).slice(0, 2).join('');
              return (
                <article className="card doc" key={d.id}>
                  <div className="avatar" aria-hidden="true">{initials}</div>
                  <div>
                    <h3 style={{ marginBottom: 4 }}>{d.name} <span className="badge ok">✓ Verified doctor</span></h3>
                    {d.hospital?.partner && <Link className="badge" href={`/hospitals/${d.hospital.slug}`} style={{ marginBottom: 4, display: 'inline-block' }}>{d.hospital.name} · Partner hospital</Link>}
                    <div className="meta">{d.specialty} · {d.qualifications}{d.yearsExperience ? ` · ${d.yearsExperience} years` : ''}</div>
                    <div className="meta">{[d.clinicAddress, d.areas.length ? `Home visits in ${d.areas.join(', ')}` : ''].filter(Boolean).join(' · ')}</div>
                    {d.timingsNote && <div className="meta">{d.timingsNote}</div>}
                    <div style={{ marginTop: 6, fontWeight: 600 }}>
                      {d.modes.map(m => `${MODE_LABEL[m as Mode]} ${rs(feeFor(d, m as Mode) ?? 0)}`).join(' · ')}
                    </div>
                  </div>
                  <div className="side" style={{ textAlign: 'end' }}>
                    <div className="meta">{nf ? `Next free: ${fmtDate(nf)}, ${fmtTime(nf)}` : `No free slots in ${cfg.bookingDaysAhead} days`}</div>
                    {open.DOCTOR && nf && <Link className="btn" style={{ marginTop: 8 }} href={`/book?kind=DOCTOR&doctor=${d.id}`}>Book</Link>}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
