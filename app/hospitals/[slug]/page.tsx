import Link from 'next/link';
import { notFound } from 'next/navigation';
import { partnerHospital } from '@/lib/queries';
import { bookableKinds } from '@/lib/settings';
import { MODE_LABEL, rs, type Mode, feeFor } from '@/lib/rules';
import { PageHead } from '@/components/ui';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const h = await partnerHospital((await params).slug);
  return { title: h ? h.name : 'Hospital' };
}

const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`;

export default async function HospitalPage({ params }: { params: Promise<{ slug: string }> }) {
  const [h, open] = await Promise.all([partnerHospital((await params).slug), bookableKinds()]);
  if (!h) notFound();
  const groups = new Map<string, typeof h.providers>();
  for (const p of h.providers) {
    const k = p.specialty || 'Other';
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return (
    <>
      <PageHead title={h.name} lead={h.tagline ?? undefined} />
      <section className="band">
        <div className="wrap" style={{ display: 'grid', gap: 24 }}>
          <div className="grid2" style={{ gap: 20 }}>
            <div className="card">
              <span className="badge ok">Partner hospital</span>
              <p style={{ marginTop: 12 }}>{h.about}</p>
            </div>
            <div className="card">
              <h3>Visit or call</h3>
              <p className="meta" style={{ marginBottom: 8 }}>{h.hours}</p>
              <ul>{h.branches.map(b => <li key={b}>{b}</li>)}</ul>
              <p style={{ marginTop: 8 }}>
                Helpline: <a href={tel(h.phone)}>{h.phone}</a>
                {h.appointmentPhone && <><br />Appointments: <a href={tel(h.appointmentPhone)}>{h.appointmentPhone}</a></>}
                {h.email && <><br />Email: <a href={`mailto:${h.email}`}>{h.email}</a></>}
                {h.website && <><br /><a href={h.website} target="_blank" rel="noreferrer">Hospital website</a></>}
              </p>
            </div>
          </div>

          {h.services.length > 0 && (
            <div>
              <h2>Services</h2>
              <div className="cards">
                {h.services.map(s => <div className="card" key={s.id}><h3>{s.name}</h3><p className="meta">{s.description}</p></div>)}
              </div>
            </div>
          )}

          <div>
            <h2>Doctors</h2>
            {h.providers.length === 0 && h.listed.length === 0 && <p className="meta">Doctor profiles are being added. Call the hospital to book in the meantime.</p>}
            {h.providers.length > 0 && h.listed.length > 0 && <p className="meta">Verified doctors can be booked online here. More of the hospital’s doctors are listed below.</p>}
            {[...groups].map(([specialty, list]) => (
              <div key={specialty} style={{ marginBottom: 20 }}>
                <h3>{specialty}</h3>
                <div style={{ display: 'grid', gap: 12 }}>
                  {list.map(p => {
                    const bookable = open.DOCTOR && p.type === 'DOCTOR';
                    return (
                      <article className="card doc" key={p.id}>
                        <div className="avatar" aria-hidden="true">{p.name.replace(/^(Prof\.\s*)?(Dr\.|Mr\.|Ms\.)?\s*/, '').split(' ').map(w => w[0]).slice(0, 2).join('')}</div>
                        <div>
                          <h3 style={{ marginBottom: 4 }}>{p.name} <span className="badge ok">✓ Verified</span></h3>
                          <div className="meta">{p.qualifications}{p.yearsExperience ? ` · ${p.yearsExperience} years` : ''}</div>
                          {p.bio && <div className="meta">{p.bio}</div>}
                          {p.timingsNote && <div className="meta">{p.timingsNote}</div>}
                          {p.modes.some(m => feeFor(p, m as Mode)) && (
                            <div style={{ marginTop: 6, fontWeight: 600 }}>{p.modes.filter(m => feeFor(p, m as Mode)).map(m => `${MODE_LABEL[m as Mode]} ${rs(feeFor(p, m as Mode) ?? 0)}`).join(' · ')}</div>
                          )}
                        </div>
                        <div className="side" style={{ textAlign: 'end' }}>
                          {bookable
                            ? <Link className="btn" href={`/book?kind=DOCTOR&doctor=${p.id}`}>Book</Link>
                            : <a className="btn ghost" href={tel(h.appointmentPhone || h.phone)}>Call to book</a>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {h.listed.length > 0 && (
            <div>
              <h2>{h.providers.length ? 'More doctors at this hospital' : 'Doctors at this hospital'}</h2>
              <p className="notice">
                Listed from {h.name}’s own doctor list. DOKTORUM has not yet checked these doctors’ registrations, so they can’t be booked online yet.
                Call the hospital to book: <a href={tel(h.appointmentPhone || h.phone)}>{h.appointmentPhone || h.phone}</a>.
              </p>
              <div className="cards">
                {h.listed.map(p => (
                  <div className="card" key={p.id}>
                    <h3 style={{ marginBottom: 4 }}>{p.name}</h3>
                    <div className="meta"><b>{p.specialty}</b>{p.qualifications ? ` · ${p.qualifications}` : ''}</div>
                    {p.bio && <p className="meta" style={{ marginTop: 6 }}>{p.bio}</p>}
                    {p.timingsNote && <p className="meta">{p.timingsNote}</p>}
                    <div className="actions">
                      <a className="btn small ghost" href={tel(h.appointmentPhone || h.phone)}>Call to book</a>
                      {p.sourceUrl && <a className="btn small ghost" href={p.sourceUrl} target="_blank" rel="noreferrer">Hospital profile</a>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
