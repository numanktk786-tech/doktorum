import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { SPECIALTIES } from '@/lib/queries';
import { MODE_LABEL, pktDateOf } from '@/lib/rules';
import { ActionForm } from '@/components/client';
import { StatusBadge } from '@/components/ui';
import { updateProviderAction } from '../../actions';
import { ReviewProvider } from '../../Controls';
import { pageRole } from '../../guard';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default async function EditProvider({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await pageRole(['ADMIN'], `/admin/providers/${id}`);
  const [p, areas] = await Promise.all([
    db.provider.findUnique({ where: { id }, include: { hospital: { select: { name: true } } } }),
    db.area.findMany({ where: { active: true }, orderBy: { code: 'asc' } })
  ]);
  if (!p) notFound();
  const specialties = p.specialty && !SPECIALTIES.includes(p.specialty) ? [p.specialty, ...SPECIALTIES] : SPECIALTIES;
  return (
    <>
      <p><Link href="/admin/providers">← All providers</Link></p>
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <h2 style={{ margin: 0 }}>{p.name}</h2>
        <StatusBadge status={p.verification} />
      </div>
      <p className="meta">
        {p.type.toLowerCase().replace('_', ' ')}{p.hospital ? ` · ${p.hospital.name}` : ''}
        {p.sourceUrl && <> · <a href={p.sourceUrl} target="_blank" rel="noreferrer">Source profile</a></>}
      </p>
      {p.reviewNote && <p className="notice">{p.reviewNote}</p>}

      <ActionForm action={updateProviderAction.bind(null, p.id)} reset={false} done="Saved." className="card">
        <h3>Profile</h3>
        <div className="grid2">
          <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" defaultValue={p.name} required /></div>
          <div className="field"><label htmlFor="phone">Mobile for SMS</label><input id="phone" name="phone" defaultValue={p.phone} inputMode="tel" required /></div>
          <div className="field"><label htmlFor="email">Email for dashboard login (optional)</label><input id="email" name="email" type="email" defaultValue={p.email ?? ''} autoCapitalize="none" placeholder="doctor@gmail.com" />
            <p className="meta">Once verified, the clinician can log in with this email to see their appointments.</p></div>
          <div className="field"><label htmlFor="specialty">Specialty</label>
            <select id="specialty" name="specialty" defaultValue={p.specialty ?? ''}><option value="">Not applicable</option>{specialties.map(s => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label htmlFor="yearsExperience">Years of experience</label><input id="yearsExperience" name="yearsExperience" type="number" min={0} max={70} defaultValue={p.yearsExperience} /></div>
        </div>
        <div className="field"><label htmlFor="qualifications">Qualifications</label><input id="qualifications" name="qualifications" defaultValue={p.qualifications} /></div>
        <div className="field"><label htmlFor="bio">Short profile (shown to patients)</label><textarea id="bio" name="bio" defaultValue={p.bio ?? ''} maxLength={400} /></div>

        <h3>Registration</h3>
        <p className="meta">PM&amp;DC for doctors and dentists, NCH for homeopaths, PNC for nurses. Check it on the council’s website before verifying.</p>
        <div className="grid2">
          <div className="field"><label htmlFor="registrationNo">Registration number</label><input id="registrationNo" name="registrationNo" defaultValue={p.registrationNo ?? ''} /></div>
          <div className="field"><label htmlFor="registrationValidUntil">Valid until</label><input id="registrationValidUntil" name="registrationValidUntil" type="date" defaultValue={p.registrationValidUntil ? pktDateOf(p.registrationValidUntil) : ''} /></div>
        </div>

        <h3>Consultations and fees</h3>
        <div className="field"><label htmlFor="clinicAddress">Clinic address</label><input id="clinicAddress" name="clinicAddress" defaultValue={p.clinicAddress ?? ''} /></div>
        <fieldset className="field"><legend>Consultation types and fee (Rs)</legend>
          {(['CLINIC', 'HOME', 'REMOTE'] as const).map(m => (
            <div className="row" key={m} style={{ marginBottom: 8 }}>
              <label className="opt" style={{ margin: 0, padding: '8px 12px', width: 220, flex: 'none' }}><input type="checkbox" name="modes" value={m} defaultChecked={p.modes.includes(m)} />{MODE_LABEL[m]}</label>
              <input aria-label={`${MODE_LABEL[m]} fee`} name={m === 'CLINIC' ? 'feeClinic' : m === 'HOME' ? 'feeHome' : 'feeRemote'} type="number" min={0} step={50} style={{ maxWidth: 160 }}
                defaultValue={(m === 'CLINIC' ? p.feeClinic : m === 'HOME' ? p.feeHome : p.feeRemote) ?? ''} placeholder="Fee" />
            </div>
          ))}
        </fieldset>
        <fieldset className="field"><legend>Sectors for home visits</legend>
          <div className="chips">{areas.map(a => <label key={a.code} className="opt" style={{ margin: 0, padding: '8px 12px' }}><input type="checkbox" name="areas" value={a.code} defaultChecked={p.areas.includes(a.code)} />{a.code}</label>)}</div>
        </fieldset>

        <h3>Timings</h3>
        <fieldset className="field"><legend>Working days</legend>
          <div className="chips">{DAYS.map((d, i) => <label key={d} className="opt" style={{ margin: 0, padding: '8px 12px' }}><input type="checkbox" name="workDays" value={i} defaultChecked={p.workDays.includes(i)} />{d}</label>)}</div>
        </fieldset>
        <div className="grid2">
          <div className="field"><label htmlFor="startHour">From (hour, 0–23)</label><input id="startHour" name="startHour" type="number" min={0} max={23} defaultValue={p.startHour} /></div>
          <div className="field"><label htmlFor="endHour">Until (hour, 1–24)</label><input id="endHour" name="endHour" type="number" min={1} max={24} defaultValue={p.endHour} /></div>
          <div className="field"><label htmlFor="slotMinutes">Appointment length</label>
            <select id="slotMinutes" name="slotMinutes" defaultValue={p.slotMinutes}>{[15, 20, 30, 45, 60].map(n => <option key={n} value={n}>{n} minutes</option>)}</select></div>
          <div className="field"><label htmlFor="timingsNote">Timings as shown to patients</label><input id="timingsNote" name="timingsNote" defaultValue={p.timingsNote ?? ''} placeholder="e.g. Monday to Friday, 4–8 pm" /></div>
        </div>
        <div><button type="submit">Save details</button></div>
      </ActionForm>

      {p.verification === 'UNDER_REVIEW' && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Review</h3>
          <p className="meta">Save the details above first. Doctors need a registration number, a fee for each consultation type and working hours before they can be verified.</p>
          <ReviewProvider id={p.id} />
        </div>
      )}
    </>
  );
}
