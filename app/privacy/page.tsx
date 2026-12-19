import { PageHead } from '@/components/ui';

export const metadata = { title: 'Privacy and consent' };

export default function Privacy() {
  return (
    <>
      <PageHead title="Privacy and consent" lead="How DOKTORUM handles your health information." />
      <section className="band">
        <div className="wrap" style={{ maxWidth: 760 }}>
          <ul>
            <li>We collect only what a visit needs: your contact details, the patient&apos;s details, the address for home visits and the notes the provider records.</li>
            <li>Providers see your information only for visits you book with them, unless you allow sharing of earlier records.</li>
            <li>Finance staff see invoices and payments, not clinical notes.</li>
            <li>Staff location is collected only while they travel to you and during the visit.</li>
            <li>Card details are handled by the payment provider and are never stored by DOKTORUM.</li>
            <li>Every privileged action by our staff is recorded in an audit log.</li>
            <li>You can withdraw consent under Account, or ask for a copy of your records through Help.</li>
          </ul>
          <p className="meta">Summary for the pilot. The full privacy policy is subject to legal review.</p>
        </div>
      </section>
    </>
  );
}
