import 'server-only';

/**
 * SMS delivery, chosen with SMS_PROVIDER:
 *  - "console": logs messages to the server log (development, or before a gateway is connected)
 *  - "twilio":  Twilio Messaging API. Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM
 *               (a Twilio phone number like +1…, an approved alphanumeric sender ID, or a
 *               Messaging Service SID starting with MG).
 *  - "http":    generic JSON gateway: POST { to, from, text } with "Authorization: Bearer <SMS_API_KEY>".
 */
export async function sendSms(to: string, text: string): Promise<void> {
  const provider = process.env.SMS_PROVIDER || 'console';
  if (provider === 'console') {
    console.log(`[sms] to ${to}: ${text}`);
    return;
  }
  if (provider === 'twilio') return sendTwilio(to, text);
  if (provider === 'http') return sendHttp(to, text);
  throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
}

/** 03XXXXXXXXX → +923XXXXXXXXX */
export const toE164 = (pkMobile: string) => '+92' + pkMobile.replace(/^0/, '');

export async function sendTwilio(to: string, text: string, fetchImpl: typeof fetch = fetch) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  if (!sid || !token || !from) throw new Error('Twilio is not configured: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM.');
  const body = new URLSearchParams({ To: toE164(to), Body: text });
  body.set(from.startsWith('MG') ? 'MessagingServiceSid' : 'From', from);
  let res: Response;
  try {
    res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  } catch (e) {
    throw new Error(`SMS not sent: could not reach Twilio (${e instanceof Error ? e.message : 'network error'})`);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = (await res.json()) as { code?: number; message?: string };
      detail = ` (Twilio ${j.code ?? ''}: ${j.message ?? ''})`;
    } catch {}
    throw new Error(`SMS not sent: Twilio returned ${res.status}${detail}`);
  }
}

async function sendHttp(to: string, text: string) {
  const url = process.env.SMS_API_URL;
  if (!url) throw new Error('SMS_API_URL is not set');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.SMS_API_KEY ?? ''}` },
    body: JSON.stringify({ to: toE164(to), from: process.env.SMS_SENDER_ID || 'DOKTORUM', text })
  });
  if (!res.ok) throw new Error(`SMS gateway returned ${res.status}`);
}
