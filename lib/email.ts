import 'server-only';
import nodemailer from 'nodemailer';

/**
 * Email delivery. With EMAIL_USER and EMAIL_APP_PASSWORD set, mail goes out through Gmail
 * (or the server in EMAIL_SMTP_HOST / EMAIL_SMTP_PORT). Without them, messages are written
 * to the server log, the same way SMS works before a gateway is connected.
 *
 * For Gmail, EMAIL_APP_PASSWORD is a 16-character "app password" from
 * myaccount.google.com/apppasswords (2-Step Verification must be on). It is not the
 * account's normal password.
 */
export function emailConfigured() {
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD);
}

let transport: nodemailer.Transporter | null = null;
function getTransport() {
  if (!transport) {
    const port = Number(process.env.EMAIL_SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.EMAIL_SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.EMAIL_USER, pass: (process.env.EMAIL_APP_PASSWORD || '').replace(/\s+/g, '') }
    });
  }
  return transport;
}

export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  if (!emailConfigured()) {
    console.log(`[email] to ${to}: ${subject} | ${text.replace(/\s+/g, ' ')}`);
    return;
  }
  try {
    await getTransport().sendMail({
      from: { name: process.env.EMAIL_FROM_NAME || 'DOKTORUM', address: process.env.EMAIL_USER! },
      to,
      subject,
      text
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unknown error';
    throw new Error(/Invalid login|Username and Password not accepted|535/i.test(msg)
      ? 'Email not sent: Gmail refused the login. Check EMAIL_USER and that EMAIL_APP_PASSWORD is an app password.'
      : `Email not sent: ${msg}`);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const normaliseEmail = (raw: string) => raw.trim().toLowerCase();
export const isValidEmail = (s: string) => s.length <= 254 && EMAIL_RE.test(s);
