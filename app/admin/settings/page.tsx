import { db } from '@/lib/db';
import { saveCatalogItemAction, saveContactAction, saveSettingsAction, sendTestSmsAction, sendTestEmailAction, setRoleAction, toggleServiceAction } from '../actions';
import { getContact } from '@/lib/contact';
import { emailConfigured } from '@/lib/email';
import { ActionButton, ActionForm } from '@/components/client';
import { bookableKinds, getSettings } from '@/lib/settings';
import { pageRole } from '../guard';

const LABELS = { homeSurcharge: 'Home-visit travel surcharge (Rs)', collectionFee: 'Home sample collection fee (Rs)', cancelFreeHours: 'Free cancellation until (hours before)', cancelLatePercent: 'Late cancellation charge (%)', bookingDaysAhead: 'Booking window (days ahead)' } as const;

export default async function AdminSettings() {
  await pageRole(['ADMIN'], '/admin/settings');
  const [open, cfg, items, staff, contact] = await Promise.all([
    bookableKinds(), getSettings(), db.catalogItem.findMany({ orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] }),
    db.user.findMany({ where: { role: { not: 'PATIENT' } }, orderBy: { role: 'asc' } }),
    getContact()
  ]);
  return (
    <div style={{ display: 'grid', gap: 32 }}>
      <section>
        <h2>Bookable services</h2>
        <p className="meta">Switch a service on only after its staffing, coverage, pricing and readiness are confirmed.</p>
        {([['DOCTOR', 'Doctor consultations'], ['NURSING', 'Home nursing'], ['LAB', 'Home sample collection']] as const).map(([k, l]) => (
          <div className="opt between" key={k} style={{ cursor: 'default' }}>
            <span>{l}<small>{open[k] ? 'Bookable on the public site' : 'Not bookable'}</small></span>
            <ActionButton className="small ghost" run={toggleServiceAction.bind(null, k, !open[k])} confirm={<>{open[k] ? 'Stop new bookings for' : 'Open bookings for'} {l.toLowerCase()}?</>}>{open[k] ? 'Pause' : 'Make bookable'}</ActionButton>
          </div>
        ))}
      </section>
      <section>
        <h2>Contact numbers</h2>
        <p className="meta">Shown to patients on every page, on booking confirmations and in confirmation texts. Use a number that is on WhatsApp (WhatsApp Business works well) and that someone answers during working hours.</p>
        <ActionForm action={saveContactAction} className="grid2" reset={false} done="Saved. The website now shows these numbers.">
          <div className="field"><label htmlFor="whatsapp">WhatsApp number</label><input id="whatsapp" name="whatsapp" inputMode="tel" placeholder="03XXXXXXXXX" defaultValue={contact.whatsapp} /></div>
          <div className="field"><label htmlFor="helpline">Helpline for calls (optional)</label><input id="helpline" name="helpline" inputMode="tel" placeholder="03XXXXXXXXX" defaultValue={contact.helpline} /></div>
          <div><button type="submit">Save numbers</button></div>
        </ActionForm>
      </section>
      <section>
        <h2>Text messages</h2>
        {(() => {
          const provider = process.env.SMS_PROVIDER || 'console';
          const twilioReady = !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
          return (
            <div className="opt between" style={{ cursor: 'default' }}>
              <span>
                {provider === 'twilio' ? (twilioReady ? 'Sending through Twilio' : 'Twilio selected, but its keys are missing') : provider === 'http' ? 'Sending through the HTTP gateway' : 'Not sending: codes go to the server log'}
                <small>{provider === 'console' ? 'Patients cannot receive login codes until SMS_PROVIDER is set to twilio in Vercel.' : 'Login codes and booking updates are sent by text.'}</small>
              </span>
              <ActionButton className="small ghost" run={sendTestSmsAction} done="Sent. Check your phone.">Send me a test SMS</ActionButton>
            </div>
          );
        })()}
        <div className="opt between" style={{ cursor: 'default' }}>
          <span>
            {emailConfigured() ? `Email login codes are sent from ${process.env.EMAIL_USER}` : 'Email not set up: email login codes go to the server log'}
            <small>{emailConfigured() ? 'People who log in by email also get booking updates by email.' : 'Add EMAIL_USER and EMAIL_APP_PASSWORD in Vercel, then redeploy.'}</small>
          </span>
          <ActionButton className="small ghost" run={sendTestEmailAction} done="Sent. Check your inbox and spam folder.">Send me a test email</ActionButton>
        </div>
      </section>
      <section>
        <h2>Fees and policy</h2>
        <ActionForm action={saveSettingsAction} className="grid2" reset={false} done="Saved.">
          {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map(k => (
            <div className="field" key={k}><label htmlFor={k}>{LABELS[k]}</label><input id={k} name={k} type="number" min={0} defaultValue={cfg[k]} /></div>
          ))}
          <div className="field"><button type="submit">Save settings</button></div>
        </ActionForm>
      </section>
      <section>
        <h2>Catalogue prices</h2>
        <div className="scroll">
          <table className="data stack">
            <thead><tr><th>Service</th><th>Type</th><th>Price and status</th></tr></thead>
            <tbody>
              {items.map(i => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td>{i.kind === 'LAB' ? 'Lab test' : 'Nursing'}</td>
                  <td>
                    <ActionForm action={saveCatalogItemAction} className="inline" reset={false} done="Saved.">
                      <input type="hidden" name="id" value={i.id} />
                      <input name="price" type="number" min={0} defaultValue={i.price} aria-label={`Price for ${i.name}`} style={{ maxWidth: 130 }} />
                      <label className="row" style={{ margin: 0 }}><input type="checkbox" name="active" defaultChecked={i.active} style={{ width: 20, minHeight: 20 }} /> Offered</label>
                      <button type="submit" className="small">Save</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>Staff roles</h2>
        <p className="meta">The person must log in once first, with their mobile number or email. Then enter that same number or email here. Dispatchers manage bookings and complaints; finance staff see payments only.</p>
        <ActionForm action={setRoleAction} className="inline" done="Role updated.">
          <input name="login" required placeholder="03XXXXXXXXX or name@gmail.com" aria-label="Mobile number or email" autoCapitalize="none" />
          <select name="role" aria-label="Role" defaultValue="DISPATCHER">{['PATIENT', 'PROVIDER', 'DISPATCHER', 'FINANCE', 'ADMIN'].map(r => <option key={r} value={r}>{r.toLowerCase()}</option>)}</select>
          <button type="submit" className="small">Set role</button>
        </ActionForm>
        <ul>{staff.map(u => <li key={u.id}>{u.name || 'Unnamed'} · {u.phone || u.email} · {u.role.toLowerCase()}</li>)}</ul>
      </section>
    </div>
  );
}
