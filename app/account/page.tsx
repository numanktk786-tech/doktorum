import { db } from '@/lib/db';
import { loginId, requireUser } from '@/lib/auth';
import { addFamilyAction, removeFamilyAction, setConsentAction, setContactPhoneAction } from '@/app/actions';
import { ActionButton, ActionForm } from '@/components/client';
import { PageHead } from '@/components/ui';
import { fmtDateTime } from '@/lib/rules';

export const metadata = { title: 'Account' };
export const dynamic = 'force-dynamic';

export default async function Account() {
  const user = await requireUser('/account');
  const [family, consents] = await Promise.all([
    db.familyMember.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } }),
    db.consent.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } })
  ]);
  const current = (type: string) => consents.find(c => c.type === type);
  const items = [
    { type: 'SHARE_RECORDS' as const, label: 'Let doctors I book see my earlier visit notes and reports' },
    { type: 'SMS_UPDATES' as const, label: 'Send me booking updates by SMS' }
  ];
  return (
    <>
      <PageHead title="Account" lead={`${user.name || 'Your account'} · ${loginId(user)}`} />
      <section className="band">
        <div className="wrap" style={{ maxWidth: 820 }}>
          {!user.phone && (
            <>
              <h2>Mobile number for booking updates</h2>
              <p className="meta">You log in with your email. We text booking updates to this number, and our team may call it about your visits.</p>
              <ActionForm action={setContactPhoneAction} className="inline" done="Saved.">
                <input name="contactPhone" required defaultValue={user.contactPhone ?? ''} placeholder="03XXXXXXXXX" aria-label="Mobile number" inputMode="numeric" />
                <button type="submit" className="small">Save</button>
              </ActionForm>
            </>
          )}
          <h2 style={user.phone ? undefined : { marginTop: 40 }}>Family members</h2>
          <p className="meta">Add relatives so you can book for them.</p>
          <ul>
            {family.length === 0 && <li className="meta">None added.</li>}
            {family.map(f => (
              <li key={f.id} className="between" style={{ padding: '6px 0' }}>
                <span>{f.name} — {f.relation}</span>
                <ActionButton className="small ghost" run={removeFamilyAction.bind(null, f.id)} confirm={<>Remove {f.name}?</>}>Remove</ActionButton>
              </li>
            ))}
          </ul>
          <ActionForm action={addFamilyAction} className="grid2">
            <div className="field"><label htmlFor="name">Name</label><input id="name" name="name" required maxLength={80} /></div>
            <div className="field"><label htmlFor="relation">Relationship</label>
              <select id="relation" name="relation"><option>Parent</option><option>Child</option><option>Spouse</option><option>Sibling</option><option>Other</option></select></div>
            <div className="field"><button type="submit">Add family member</button></div>
          </ActionForm>

          <h2 style={{ marginTop: 40 }}>Consent</h2>
          <p className="meta">Each change is recorded. You can withdraw consent at any time.</p>
          {items.map(i => {
            const c = current(i.type);
            const granted = c ? c.granted : false;
            return (
              <div className="opt" key={i.type} style={{ cursor: 'default', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <span>{i.label}<small>{granted ? 'Given' : 'Not given'}{c ? ` · ${fmtDateTime(c.createdAt)}` : ''}</small></span>
                <ActionButton className="small ghost" run={setConsentAction.bind(null, i.type, !granted)}>{granted ? 'Withdraw' : 'Give consent'}</ActionButton>
              </div>
            );
          })}
          <h3 style={{ marginTop: 24 }}>Consent history</h3>
          <ul className="meta">{consents.map(c => <li key={c.id}>{fmtDateTime(c.createdAt)} — {c.type.replace(/_/g, ' ').toLowerCase()}: {c.granted ? 'given' : 'withdrawn'}</li>)}</ul>
        </div>
      </section>
    </>
  );
}
