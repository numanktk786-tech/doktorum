import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getContact } from '@/lib/contact';
import { pageRole } from '../guard';

export const metadata = { title: 'How to use DOKTORUM' };

type Step = [string, React.ReactNode];
const Section = ({ id, title, who, steps }: { id: string; title: string; who: string; steps: Step[] }) => (
  <section id={id} className="card" style={{ marginBottom: 16 }}>
    <h2 style={{ marginBottom: 4 }}>{title}</h2>
    <p className="meta" style={{ marginBottom: 10 }}>{who}</p>
    <ol style={{ paddingInlineStart: 20, display: 'grid', gap: 8 }}>
      {steps.map(([h, body]) => <li key={h}><b>{h}.</b> {body}</li>)}
    </ol>
  </section>
);

export default async function Guide() {
  await pageRole(['ADMIN', 'DISPATCHER', 'FINANCE'], '/admin/guide');
  const [user, contact] = await Promise.all([requireUser('/admin/guide'), getContact()]);
  const admin = user.role === 'ADMIN';
  return (
    <div style={{ maxWidth: 860 }}>
      <p className="meta">A short guide to running DOKTORUM day to day. Steps marked for admins are only visible to the admin role.</p>
      <nav className="row" style={{ margin: '8px 0 20px', flexWrap: 'wrap' }} aria-label="Guide sections">
        {admin && <a href="#setup">First-time setup</a>}
        {admin && <a href="#doctors">Adding doctors</a>}
        {user.role !== 'FINANCE' && <a href="#daily">Every day</a>}
        {user.role !== 'FINANCE' && <a href="#lab">Lab samples</a>}
        {user.role !== 'DISPATCHER' && <a href="#money">Payments and refunds</a>}
        {user.role !== 'FINANCE' && <a href="#complaints">Complaints</a>}
        <a href="#rules">Safety rules</a>
      </nav>

      {admin && (
        <Section id="setup" title="First-time setup" who="Admin, once" steps={[
          ['Load starting data', <>Open <Link href="/admin/hospitals">Hospitals</Link> and use <b>Set up</b>: add the pilot sectors and import Saeed International Hospital.</>],
          ['Set your WhatsApp number', <>In <Link href="/admin/settings">Services and settings → Contact numbers</Link>, enter the WhatsApp number patients should message{contact.whatsapp ? <> (now {contact.whatsapp})</> : null}. It appears on every page, on booking confirmations and in confirmation texts.</>],
          ['Check text messages', <>In the same page, press <b>Send me a test SMS</b>. If it fails, the Twilio keys in Vercel need fixing.</>],
          ['Fees and prices', <>Check the home-visit surcharge, sample collection fee and cancellation policy, then the nursing and lab test prices in the catalogue.</>],
          ['Give your team access', <>Ask each team member to log in once with their own mobile number or email. Then, in <b>Staff roles</b>, enter that same number or email and make them <i>Dispatcher</i> (bookings, lab, complaints) or <i>Finance</i> (payments only).</>],
          ['Open bookings', <>Turn each service on under <b>Bookable services</b> only when staff, coverage and prices are ready.</>]
        ]} />
      )}

      {admin && (
        <Section id="doctors" title="Adding and verifying doctors" who="Admin" steps={[
          ['Open the doctor', <>In <Link href="/admin/providers">Provider verification</Link>, press <b>Edit details</b>.</>],
          ['Fill in the essentials', <>Their <b>own mobile number</b> (for SMS and mobile login) and, if they prefer, their <b>email</b> (for email login), PM&amp;DC number and expiry date, consultation fee, working days and hours. Save.</>],
          ['Check the registration', <>Look the number up on the PM&amp;DC website and see the original documents.</>],
          ['Verify', <>Write what you checked in the review note and press <b>Verify</b>. The doctor appears in search and can be booked online straight away.</>],
          ['Tell the doctor', <>Send them the website link. They log in with that number or email and open <b>My appointments</b> to see patients, mark visits seen and add days off.</>],
          ['Partner hospital page', <>Once the agreement is signed, press <b>List as partner</b> in <Link href="/admin/hospitals">Hospitals</Link>. Unverified hospital doctors show as “call to book” until you verify them.</>]
        ]} />
      )}

      {user.role !== 'FINANCE' && (
        <Section id="daily" title="Every day: bookings" who="Admin and dispatchers" steps={[
          ['Check new bookings', <>Open <Link href="/admin/bookings">Bookings and dispatch</Link> each morning and through the day. Every new booking is already confirmed to the patient by SMS.</>],
          ['Confirm on WhatsApp', <>Press <b>WhatsApp patient</b> under the patient’s name. WhatsApp opens with a ready-written confirmation (reference, time, place, total). Check it and press send. Use this for home visits especially, so the patient can share a location pin.</>],
          ['Assign staff', <>For home nursing, choose a nurse who covers the patient’s sector and press <b>Assign</b>. The nurse sees the visit in their <b>My appointments</b> page.</>],
          ['Follow the visit', <>Doctors and nurses update progress themselves (accepted, on the way, seen). If they can’t, press the <b>Mark …</b> button here.</>],
          ['No-shows', <>If the patient was not there, press <b>No-show</b>. The time slot is freed.</>],
          ['Patient messages', <>Patients message your WhatsApp with their booking reference. Look it up with <b>Ctrl+F</b> on the bookings page, or open <i>/bookings/DK-000123</i>.</>]
        ]} />
      )}

      {user.role !== 'FINANCE' && (
        <Section id="lab" title="Lab samples" who="Admin and dispatchers" steps={[
          ['Assign a phlebotomist', <>In <Link href="/admin/lab">Lab samples</Link>, assign staff for each collection. Remind fasting patients the evening before on WhatsApp.</>],
          ['Track the sample', <>Mark <b>sample collected</b>, <b>received by lab</b> and <b>processing</b> as it moves.</>],
          ['Release the report', <>Only an admin can release: enter the reviewing pathologist’s name and registration, the result summary, tick the confirmation, then <b>Approve and release</b>. The patient sees it in their booking.</>]
        ]} />
      )}

      {user.role !== 'DISPATCHER' && (
        <Section id="money" title="Payments and refunds" who="Admin and finance" steps={[
          ['Confirm payments', <>In <Link href="/admin/payments">Payments</Link>, for cash or bank transfer, enter the receipt or transaction reference and press <b>Confirm paid</b>. JazzCash/Easypaisa confirmations arrive automatically once connected.</>],
          ['Refunds', <>When a paid booking is cancelled, the refund amount is calculated for you. Send the money, then press <b>Mark refunded</b>.</>]
        ]} />
      )}

      {user.role !== 'FINANCE' && (
        <Section id="complaints" title="Complaints" who="Admin and dispatchers" steps={[
          ['Assign', <>In <Link href="/admin/complaints">Complaints</Link>, assign each new one to the right person.</>],
          ['Resolve', <>Contact the patient (WhatsApp or call), fix the problem, then write what was done and press <b>Resolve</b>. The patient gets an SMS.</>]
        ]} />
      )}

      <Section id="rules" title="Safety rules" who="Everyone" steps={[
        ['Emergencies', <>DOKTORUM is not an emergency service. If a patient describes chest pain, breathing difficulty, heavy bleeding or collapse, tell them to call <b>1122</b> or go to the nearest emergency department immediately.</>],
        ['Verification', <>Never verify a doctor or nurse without checking their registration yourself.</>],
        ['Money', <>Never mark a payment as paid without a receipt or bank/wallet reference.</>],
        ['Privacy', <>Share patient details only with the staff treating them. Don’t forward reports or addresses in group chats.</>],
        ['Everything is logged', <>Every change is recorded in the {admin ? <Link href="/admin/audit">audit log</Link> : 'audit log'} with your name.</>]
      ]} />
    </div>
  );
}
