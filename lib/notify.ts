import 'server-only';
import { sendSms } from './sms';
import { sendEmail } from './email';
import { reachPhone } from './auth';

type Reachable = { phone: string | null; contactPhone?: string | null; email?: string | null };

/** The fields to select on a booking's user to be able to notify them. */
export const NOTIFY_FIELDS = { phone: true, contactPhone: true, email: true } as const;

/**
 * Send a booking update by SMS and, for people who log in by email, by email too.
 * Never throws: a failed message must not undo the change it reports.
 */
export async function notifyUser(u: Reachable, text: string) {
  const phone = reachPhone(u);
  if (phone) {
    try { await sendSms(phone, text); } catch (e) { console.error('SMS failed', e); }
  }
  if (u.email) {
    const subject = text.replace(/^DOKTORUM:\s*/, '').split(/(?<=\.)\s/)[0].slice(0, 90);
    try { await sendEmail(u.email, `DOKTORUM: ${subject}`, `${text}\n\nYou can see your bookings at any time after logging in.`); } catch (e) { console.error('Email failed', e); }
  }
}

/** Text a bare mobile number (a provider applicant or a complaint contact). Never throws. */
export async function smsQuietly(phone: string, text: string) {
  try { await sendSms(phone, text); } catch (e) { console.error('SMS failed', e); }
}
