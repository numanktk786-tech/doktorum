import { db } from '@/lib/db';
import { applyProviderAction } from '@/app/actions';
import { ActionForm } from '@/components/client';
import { PageHead } from '@/components/ui';
import { SPECIALTIES } from '@/lib/queries';
import { MODE_LABEL } from '@/lib/rules';

export const metadata = { title: 'Join as a provider' };
export const dynamic = 'force-dynamic';

const TYPES: [string, string][] = [['DOCTOR', 'Doctor'], ['NURSE', 'Nurse'], ['LHV', 'Lady health visitor (LHV)'], ['PHYSIOTHERAPIST', 'Physiotherapist'], ['LAB_TECHNICIAN', 'Lab technician'], ['PHLEBOTOMIST', 'Phlebotomist'], ['CAREGIVER', 'Caregiver'], ['HOMEOPATH', 'Homeopath'], ['PSYCHOLOGIST', 'Psychologist']];

export default async function Join() {
  const areas = await db.area.findMany({ where: { active: true }, orderBy: { code: 'asc' } });
  return (
    <>
      <PageHead title="Join as a provider" lead="Doctors, nurses, LHVs, physiotherapists, lab technicians, phlebotomists and caregivers can apply. Your profile goes live only after our team verifies your credentials." />
      <section className="band">
        <div className="wrap wizard">
          <ActionForm action={applyProviderAction} className="card" done="Application received. We will call you to verify your documents.">
            <div className="grid2">
              <div className="field"><label htmlFor="type">I am a</label><select id="type" name="type">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <div className="field"><label htmlFor="name">Full name</label><input id="name" name="name" required maxLength={80} /></div>
              <div className="field"><label htmlFor="phone">Mobile number</label><input id="phone" name="phone" required inputMode="numeric" placeholder="03XXXXXXXXX" /></div>
              <div className="field"><label htmlFor="cnic">CNIC</label><input id="cnic" name="cnic" required placeholder="12345-1234567-1" /></div>
              <div className="field"><label htmlFor="registrationNo">PM&amp;DC or nursing council registration no.</label><input id="registrationNo" name="registrationNo" maxLength={40} placeholder="Required for doctors, nurses and LHVs" /></div>
              <div className="field"><label htmlFor="registrationValidUntil">Registration valid until</label><input id="registrationValidUntil" name="registrationValidUntil" type="date" /></div>
              <div className="field"><label htmlFor="qualifications">Qualifications</label><input id="qualifications" name="qualifications" required maxLength={200} placeholder="MBBS, FCPS" /></div>
              <div className="field"><label htmlFor="specialty">Specialty</label><select id="specialty" name="specialty"><option value="">Not applicable</option>{SPECIALTIES.map(s => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label htmlFor="fee">Proposed fee per visit (Rs)</label><input id="fee" name="fee" type="number" min={0} step={100} /></div>
              <div className="field"><label htmlFor="clinicAddress">Clinic address (if any)</label><input id="clinicAddress" name="clinicAddress" maxLength={200} /></div>
            </div>
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
              <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Sectors you can serve</legend>
              <div className="chips">{areas.map(a => <label key={a.code} className="opt" style={{ margin: 0, padding: '8px 12px' }}><input type="checkbox" name="areas" value={a.code} />{a.code}</label>)}</div>
            </fieldset>
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
              <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Visit types</legend>
              <div className="chips">{Object.entries(MODE_LABEL).map(([k, v]) => <label key={k} className="opt" style={{ margin: 0, padding: '8px 12px' }}><input type="checkbox" name="modes" value={k} />{v}</label>)}</div>
            </fieldset>
            <label className="opt"><input type="checkbox" required /><span>I confirm these details are accurate and agree to identity, credential and background checks.</span></label>
            <button type="submit">Submit application</button>
          </ActionForm>
          <aside className="card summary">
            <h3>What happens next</h3>
            <ol style={{ paddingInlineStart: 20, margin: 0 }}>
              <li>We check your registration number and its validity date with the licensing body.</li>
              <li>We call you to see your original documents and arrange reference and background checks.</li>
              <li>Once verified, your profile goes live and you can receive bookings.</li>
            </ol>
          </aside>
        </div>
      </section>
    </>
  );
}
