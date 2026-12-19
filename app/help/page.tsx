import { getUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { complaintAction } from '@/app/actions';
import { ActionForm } from '@/components/client';
import { PageHead, StatusBadge } from '@/components/ui';
import { complaintRef, fmtPhone, waLink } from '@/lib/rules';
import { getContact } from '@/lib/contact';
import QRCode from 'qrcode';

export const metadata = { title: 'Help and complaints' };
export const dynamic = 'force-dynamic';

const FAQ: [string, string][] = [
  ['Can I book for a family member?', 'Yes. Add them under Account, then choose them as the patient when you book.'],
  ['When is my payment marked as paid?', 'Only after DOKTORUM finance or the payment provider confirms it. A screen in the app alone never marks a payment as paid.'],
  ['How do I get my lab report?', "It appears in your booking once the laboratory's authorised reviewer releases it, and we send you an SMS."],
  ['What if the provider does not arrive?', 'Raise a complaint below with your booking reference. A no-show by the provider is refunded in full.'],
  ['Do you offer emergency or ambulance services?', 'No. For emergencies call Rescue 1122 or Edhi 115.']
];

export default async function Help() {
  const [user, contact] = await Promise.all([getUser(), getContact()]);
  const qr = contact.whatsapp ? await QRCode.toDataURL(waLink(contact.whatsapp, 'Assalam o Alaikum, I need help with DOKTORUM.'), { margin: 1, width: 320, color: { dark: '#0f3d3a', light: '#ffffff' } }) : null;
  const mine = user ? await db.complaint.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } }) : [];
  return (
    <>
      <PageHead title="Help and complaints" lead="We aim to reply to every request within one working day." />
      <section className="band">
        <div className="wrap wizard">
          <div>
            <h2>Common questions</h2>
            {FAQ.map(([q, a]) => (
              <details className="card" style={{ marginBottom: 10 }} key={q}>
                <summary style={{ fontWeight: 700, cursor: 'pointer', minHeight: 28 }}>{q}</summary>
                <p style={{ margin: '10px 0 0' }}>{a}</p>
              </details>
            ))}
          </div>
          <div>
            {(contact.whatsapp || contact.helpline) && (
              <div className="card" style={{ marginBottom: 16 }}>
                <h3>Talk to us</h3>
                <p className="meta">For quick questions about a booking, message or call our team.</p>
                <div className="actions">
                  {contact.whatsapp && <a className="btn small" style={{ background: '#1f8f4e' }} href={waLink(contact.whatsapp, 'Assalam o Alaikum, I need help with DOKTORUM.')} target="_blank" rel="noreferrer">WhatsApp {fmtPhone(contact.whatsapp)}</a>}
                  {contact.helpline && <a className="btn small ghost" href={`tel:${contact.helpline}`}>Call {fmtPhone(contact.helpline)}</a>}
                </div>
                {qr && (
                  <figure className="wa-qr">
                    <img src={qr} width={160} height={160} alt={`QR code to chat with DOKTORUM on WhatsApp, ${fmtPhone(contact.whatsapp)}`} />
                    <figcaption className="meta">On a computer? Scan with your phone camera to open the chat.</figcaption>
                  </figure>
                )}
              </div>
            )}
            <ActionForm action={complaintAction} className="card" done="Thank you. Your reference is {ref}.">
              <h3>Raise a complaint or request</h3>
              <div className="field"><label htmlFor="type">Type</label>
                <select id="type" name="type">{['Provider did not arrive', 'Billing or refund', 'Quality of care', 'Report or results', 'Privacy concern', 'Other'].map(t => <option key={t}>{t}</option>)}</select></div>
              <div className="field"><label htmlFor="bookingRef">Booking reference (optional)</label><input id="bookingRef" name="bookingRef" placeholder="DK-000123" /></div>
              {!user && <div className="field"><label htmlFor="contact">Mobile number</label><input id="contact" name="contact" required inputMode="numeric" placeholder="03XXXXXXXXX" /></div>}
              <div className="field"><label htmlFor="text">What happened?</label><textarea id="text" name="text" required maxLength={3000} /></div>
              <button type="submit">Submit</button>
            </ActionForm>
            {mine.length > 0 && (
              <div className="card" style={{ marginTop: 16 }}>
                <h3>Your requests</h3>
                {mine.map(c => <p key={c.id} className="between" style={{ margin: 0 }}><span>{complaintRef(c.number)} · {c.type}</span><StatusBadge status={c.status} /></p>)}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
